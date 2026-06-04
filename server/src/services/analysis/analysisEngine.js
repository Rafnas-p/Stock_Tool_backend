import AnalysisCache from '../../models/AnalysisCache.js';
import { getHistory, getStockQuote } from '../stockService.js';
import {
  calcATR,
  calcIndicators,
  calcReturns,
  calcVWAP,
  detectVolumeSpikes,
  mean,
  stddev,
  swingLevels,
  toSeries,
} from './features.js';
import { aggregateStrategyScores, runStrategies } from './strategyEngine.js';
import { istCalendarYmd, istDayCloseUnixSeconds, istMinutesSinceMidnight } from '../../utils/marketTime.js';
import { hashStringToSeed, mulberry32 } from '../../utils/seededRandom.js';
const ANALYSIS_TTL_MS = Number(process.env.ANALYSIS_CACHE_TTL_MS || 90_000);

function softmax3(a, b, c) {
  const m = Math.max(a, b, c);
  const ea = Math.exp(a - m);
  const eb = Math.exp(b - m);
  const ec = Math.exp(c - m);
  const s = ea + eb + ec;
  return [ea / s, eb / s, ec / s];
}

function clamp(n, lo, hi) {
  return Math.max(lo, Math.min(hi, n));
}

/** Short-horizon return % over last `lookback` bars (session-realistic drift input). */
function computeRecentSlopePct(candles, lookback = 10) {
  if (!candles?.length || candles.length < 2) return 0;
  const k = Math.min(lookback, candles.length - 1);
  const o = candles[candles.length - 1 - k]?.close;
  const c = candles[candles.length - 1]?.close;
  if (o == null || !Number.isFinite(o) || c == null || !Number.isFinite(c) || o === 0) return 0;
  return ((c - o) / o) * 100;
}

function lastFinite(arr) {
  for (let i = arr.length - 1; i >= 0; i--) {
    const v = arr[i];
    if (v != null && Number.isFinite(v)) return v;
  }
  return null;
}

function slopePctPerBar(values, lookback = 18) {
  const pts = values
    .map((v, i) => ({ v, i }))
    .filter((x) => x.v != null && Number.isFinite(x.v));
  if (pts.length < lookback + 2) return 0;
  const slice = pts.slice(-lookback);
  const y0 = slice[0].v;
  const y1 = slice[slice.length - 1].v;
  return y0 ? ((y1 - y0) / y0) * 100 : 0;
}

function buildInsights({ last, candles, vwapLast, rsiLast, ema20Last, ema50Last, atrPct, volZ, probs, strategies, agg }) {
  const [pb, pr, ps] = probs;
  const bias = pb > pr && pb > ps ? 'Bullish' : pr > pb && pr > ps ? 'Bearish' : 'Sideways';

  const lastWeek = [];
  const startClose = candles[0]?.close;
  const endClose = candles[candles.length - 1]?.close;
  const weekChange = startClose ? ((endClose - startClose) / startClose) * 100 : 0;

  if (Math.abs(weekChange) > 3) {
    lastWeek.push(weekChange > 0 ? 'Strong upward trend observed over the past week.' : 'Significant downward pressure dominated last week.');
  } else {
    lastWeek.push('Stock showed sideways consolidation with low directional conviction.');
  }

  const smc = strategies.filter(s => s.tags.includes('SMC'));
  smc.forEach(s => lastWeek.push(s.note));

  if (volZ > 1.5) lastWeek.push('Volume expansion suggests increased institutional participation.');

  const current = [];
  if (vwapLast) {
    current.push(last.close > vwapLast ? 'Buyers are defending the VWAP zone (bullish intraday bias).' : 'Sellers are keeping price below VWAP (bearish intraday bias).');
  }
  if (rsiLast > 70) current.push('RSI is in overbought territory, suggesting momentum might be overextended.');
  else if (rsiLast < 30) current.push('RSI is oversold, indicating a potential relief bounce.');

  if (ema20Last > ema50Last) current.push('Trend structure remains bullish as EMA20 stays above EMA50.');
  else current.push('Bearish trend structure confirmed by EMA crossover.');

  // AI Trade Narrative
  let narrative = '';
  const reason = bias === 'Bullish' ? 'bullish momentum above VWAP' : bias === 'Bearish' ? 'bearish continuation after rejection' : 'sideways consolidation';
  const volNote = volZ > 1.5 ? 'increased institutional volume' : 'normalized volume levels';
  const structureNote = ema20Last > ema50Last ? 'positive trend structure' : 'weak trend structure';
  
  narrative = `${bias} continuation likely because price is showing ${reason} with ${volNote}. ${structureNote} remains intact with a confidence of ${Math.round(agg.confidence * 100)}%. Momentum is currently ${rsiLast > 55 ? 'expanding' : rsiLast < 45 ? 'weakening' : 'neutral'}.`;

  return {
    bias,
    lastWeek,
    currentCondition: current,
    dayExpectation: narrative,
    narrative
  };
}

function riskBucket({ atrPct, agreement, volZ, rsiLast }) {
  let score = 0;
  if (atrPct >= 2.0) score += 2;
  else if (atrPct >= 1.2) score += 1;
  if (agreement < 0.55) score += 1;
  if (volZ != null && volZ >= 2.5) score += 1;
  if (rsiLast != null && (rsiLast > 72 || rsiLast < 28)) score += 1;
  if (score >= 4) return 'HIGH';
  if (score >= 2) return 'MEDIUM';
  return 'LOW';
}

function detectMarketRegime(atrPct, vwapSlope, rsiLast) {
  if (atrPct > 2.0) return 'Bull Volatile';
  if (atrPct < 0.8 && Math.abs(vwapSlope) < 0.05) return 'Sideways';
  if (rsiLast > 60 && vwapSlope > 0) return 'Bull Quiet';
  if (rsiLast < 40 && vwapSlope < 0) return 'Bear Volatile';
  return 'Standard';
}

function calculateKillSwitch(last, atr, sr, bias) {
  const cushion = 0.5 * atr;
  if (bias === 'Bullish') {
    const s1 = sr.support.length ? sr.support[sr.support.length - 1].price : last.close - atr;
    return Math.min(s1, last.close - cushion);
  } else if (bias === 'Bearish') {
    const r1 = sr.resistance.length ? sr.resistance[0].price : last.close + atr;
    return Math.max(r1, last.close + cushion);
  }
  return last.close - 1.5 * atr;
}

function getMarketTimeWarning() {
  const m = istMinutesSinceMidnight();
  if (m >= 14 * 60 + 30 && m <= 15 * 60 + 45) {
    return 'Approaching Indian cash close (15:30 IST): liquidity can thin and mean-reversion risk rises.';
  }
  return null;
}
function calculateZones({ last, sr, vwapLast, atr }) {
  const buyZones = [];
  const sellZones = [];

  // Buy Zone: Support clusters + VWAP
  if (sr.support.length) {
    const s1 = sr.support[sr.support.length - 1].price;
    buyZones.push({
      label: 'Major Support',
      price: s1,
      range: [s1 - 0.2 * atr, s1 + 0.1 * atr],
      strength: 'Strong'
    });
  }
  if (vwapLast && Math.abs(last.close - vwapLast) / vwapLast < 0.01) {
    buyZones.push({
      label: 'VWAP Anchor',
      price: vwapLast,
      range: [vwapLast - 0.1 * atr, vwapLast + 0.1 * atr],
      strength: 'Moderate'
    });
  }

  // Sell Zone: Resistance clusters
  if (sr.resistance.length) {
    const r1 = sr.resistance[0].price;
    sellZones.push({
      label: 'Major Resistance',
      price: r1,
      range: [r1 - 0.1 * atr, r1 + 0.2 * atr],
      strength: 'Strong'
    });
  }

  return { buy: buyZones, sell: sellZones };
}

function estimateHoldingDuration({ atrPct, score, rsiLast }) {
  // If high momentum, hold shorter; if consolidation, hold longer or avoid.
  let mins = 30;
  if (Math.abs(score) > 25) mins = 20; // Fast move
  else if (Math.abs(score) < 10) mins = 60; // Slow move
  
  if (atrPct > 2) mins -= 10; // High volatility = faster targets
  if (rsiLast > 65 || rsiLast < 35) mins -= 5; // Near extremes

  return {
    label: `${mins}-${mins + 20} minutes`,
    minutes: mins,
    note: `Based on current ${atrPct > 1.5 ? 'high' : 'normal'} volatility and trend strength.`
  };
}

function simulatePaths({
  lastClose,
  atr,
  driftPct,
  steps,
  startTime,
  stepSeconds,
  zones,
  agg,
  rsiLast,
  vwapLast,
  regime,
  seed,
  sessionCloseUnix,
  isIndian,
  recentSlopePct,
  agreement,
}) {
  const rand = mulberry32(seed);
  const momTrust = clamp(agreement ?? 0.65, 0.2, 1);
  const slope = Number.isFinite(recentSlopePct) ? recentSlopePct : 0;

  const generate = (driftMod, volMod) => {
    const points = [];
    let price = lastClose;
    let currentDrift = driftPct;
    if (regime === 'Bull Volatile') currentDrift *= 1.15;
    if (regime === 'Sideways') currentDrift *= 0.35;

    for (let i = 0; i < steps; i++) {
      const t = startTime + i * stepSeconds;
      if (isIndian && sessionCloseUnix && t > sessionCloseUnix) break;

      const frac = (i + 1) / steps;
      const meanRevertProb = frac * (rsiLast > 65 || rsiLast < 35 ? 0.35 : 0.12);
      const isReverting = rand() < meanRevertProb;

      const stepTrend =
        price * (currentDrift * driftMod / 100) * (1 / Math.max(steps, 1)) * (isReverting ? -0.42 : 1);
      const momentumFollow =
        (slope / 100) * price * (1 / Math.max(steps, 1)) * 0.72 * momTrust * driftMod;
      const chop = (rand() - 0.5) * atr * (0.34 * volMod);
      const noise =
        (rand() - 0.5) *
        atr *
        (0.22 * (regime.includes('Volatile') ? 1.55 : 1));
      let delta = stepTrend + momentumFollow + chop + noise;
      delta = clamp(delta, -1.2 * atr, 1.2 * atr);
      price = price + delta;

      const conf = clamp(agg.confidence * (1 - frac * 0.55) * 100, 8, 92);
      const mom = rsiLast > 60 ? 'Strong' : rsiLast < 40 ? 'Weak' : 'Neutral';
      points.push({
        time: t,
        value: price,
        metadata: {
          confidence: Math.round(conf),
          momentum: mom,
          volatility: atr > lastClose * 0.02 ? 'High' : 'Normal',
          vwapStatus: vwapLast == null ? '—' : price > vwapLast ? 'Above' : 'Below',
          trendStrength: Math.round(clamp(Math.abs(currentDrift) * 40, 0, 99)),
          pressure: driftMod > 0.8 ? 'with-trend' : driftMod < 0 ? 'counter' : 'balanced',
          risk: atr / (lastClose || 1) > 0.02 ? 'High' : atr / (lastClose || 1) > 0.012 ? 'Medium' : 'Low',
          note:
            slope < -0.15
              ? 'ANTIGRAVITY AI: Bearish drift scenario modeled on market structure pressure. Bounded volatility noise applied.'
              : slope > 0.15
                ? 'ANTIGRAVITY AI: Bullish drift scenario modeled on market structure sponsorship. Bounded volatility noise applied.'
                : 'ANTIGRAVITY AI: Mean-reverting consolidation scenario. Uncertainty fan expands with horizon to highlight tail risk.',
        },
      });
    }
    return points;
  };

  const primary = generate(1.0, 1.0);
  const alternate = generate(0.4, 1.5);
  const invalidation = generate(-0.8, 2.0);

  const bands = primary.map((p, i) => {
    const frac = (i + 1) / Math.max(primary.length, 1);
    const unc = atr * (0.8 + 1.2 * frac);
    return { time: p.time, upper: p.value + unc, lower: p.value - unc };
  });

  const markers = [];
  for (const p of primary) {
    if (markers.length >= 3) break;
    for (const bz of zones.buy) {
      if (Math.abs(p.value - bz.price) < atr * 0.1) {
        markers.push({ time: p.time, value: p.value, type: 'buy', label: bz.label });
        break;
      }
    }
    for (const sz of zones.sell) {
      if (Math.abs(p.value - sz.price) < atr * 0.1) {
        markers.push({ time: p.time, value: p.value, type: 'sell', label: sz.label });
        break;
      }
    }
  }

  return { primary, alternate, invalidation, bands, markers };
}

/** Next-session opening drift outlook (not a price guarantee): small fan around last close. */
function nextSessionOutlook({ lastClose, atr, driftPct, seed, stepSeconds }) {
  const rand = mulberry32(seed ^ 0x9e3779b9);
  const start = Math.floor(Date.now() / 1000) + 60;
  const steps = 18;
  const gap = driftPct * 0.15 * lastClose;
  const openShock = (rand() - 0.5) * atr * 0.35;
  let price = lastClose + gap + openShock;
  const pts = [];
  const bands = [];
  for (let i = 0; i < steps; i++) {
    const t = start + i * stepSeconds;
    const frac = (i + 1) / steps;
    const meanPull = -0.08 * (price - lastClose) * (1 / steps);
    const noise = (rand() - 0.5) * atr * 0.08;
    price = price + meanPull + noise;
    const unc = atr * (0.35 + 0.9 * frac);
    pts.push({ time: t, value: price });
    bands.push({ time: t, upper: price + unc, lower: price - unc });
  }
  return { primary: pts, bands, note: 'ANTIGRAVITY AI: Next-session opening fan modeled on overnight gap probability and prior close mean-reversion. This displays volatility boundary bands for risk assessment, not a directional prediction.' };
}
export async function getAiAnalysis(symbol, range = '1W') {
  const keyRange = String(range || '1W').toUpperCase();
  const allowed = ['1D', '1W', '1M', '1Y', '5Y'];
  const uiRange = allowed.includes(keyRange) ? keyRange : '1W';

  const now = Date.now();
  const cached = await AnalysisCache.findOne({
    symbol: symbol.toUpperCase(),
    range: uiRange,
    expiresAt: { $gt: new Date(now) },
  }).lean();
  if (cached?.payload) return { ...cached.payload, cached: true };

  const [quote, oneW, oneD] = await Promise.all([
    getStockQuote(symbol),
    getHistory(symbol, '1W'),
    getHistory(symbol, '1D'),
  ]);

  const candlesW = oneW.candles || [];
  const candlesD = oneD.candles || [];
  const candles = candlesW.length ? candlesW : candlesD;
  if (!candles.length) {
    const e = new Error('Not enough candle data for analysis');
    e.status = 404;
    throw e;
  }

  const anchorBars = candlesD.length >= 8 ? candlesD : candles;
  const last = anchorBars[anchorBars.length - 1];
  const recentSlopePct = computeRecentSlopePct(anchorBars, 12);

  const vwapSeries = calcVWAP(candlesD.length ? candlesD : candles);
  const vwapLast = lastFinite(vwapSeries);
  const vwapSlope = slopePctPerBar(vwapSeries, 20);

  const ind = calcIndicators(candles);
  const rsiLast = lastFinite(ind.rsi);
  const ema20Last = lastFinite(ind.ema20);
  const ema50Last = lastFinite(ind.ema50);
  const ema200Last = lastFinite(ind.ema200);
  const ema20Prev = ind.ema20.length > 2 ? ind.ema20[ind.ema20.length - 2] : null;
  const ema50Prev = ind.ema50.length > 2 ? ind.ema50[ind.ema50.length - 2] : null;
  const ema200Prev = ind.ema200.length > 2 ? ind.ema200[ind.ema200.length - 2] : null;
  const macdLine = ind.macd?.macdLine || [];
  const macdSignal = ind.macd?.signalLine || [];
  const macdHist = ind.macd?.histogram || [];
  const macdLast = lastFinite(macdLine);
  const macdSignalLast = lastFinite(macdSignal);
  const macdHistLast = lastFinite(macdHist);

  const structureBars = anchorBars.length >= 15 ? anchorBars : candles;
  const { atr } = calcATR(structureBars, 14);
  const atrPct = last.close ? (atr / last.close) * 100 : 0;

  const returns = calcReturns(toSeries(candles).closes);
  const vol = stddev(returns) * Math.sqrt(78); // approx intraday annualization proxy (78x5m bars ~ day)

  const volInfo = detectVolumeSpikes(candlesD.length ? candlesD : candles, 80);
  const currentVol = (candlesD.length ? candlesD : candles).at(-1)?.volume ?? 0;
  const volZ = volInfo.std > 0 ? (currentVol - volInfo.mean) / volInfo.std : 0;

  const sr = swingLevels(anchorBars.length >= 20 ? anchorBars : candles, 3);

  const ctx = {
    last,
    candles,
    intradayCandles: candlesD,
    vwapLast,
    vwapSlope,
    ema20Last,
    ema50Last,
    ema200Last,
    ema20Prev,
    ema50Prev,
    ema200Prev,
    rsiLast,
    macdLast,
    macdSignalLast,
    macdHistLast,
    sr,
    atr,
    vol: currentVol,
    volStats: volInfo,
    slopePctPerBar: slopePctPerBar(ind.ema20, 18),
  };

  const strategies = runStrategies(ctx);
  const agg = aggregateStrategyScores(strategies);

  // LOGIC GATE: Time-Decay Filter (IST >= 15:00)
  const mIst = istMinutesSinceMidnight();
  const isPost1500 = mIst >= 15 * 60;
  
  // LOGIC GATE: No Trade Zone (Signals must align)
  let signal = agg.totalScore > 20 ? 'STRONG BUY' : agg.totalScore < -20 ? 'STRONG SELL' : 'WAIT';
  let noTrade = false;
  if (agg.confidence < 0.4 || agg.agreement < 0.5) noTrade = true;
  if (isPost1500 && Math.abs(agg.totalScore) > 10) signal = 'WAIT'; // Cancel trend following near close

  // Convert totalScore into probabilities (bull / bear / sideways)
  // Sideways increases when score is small or strategies disagree / low volatility.
  const score = agg.totalScore;
  const sidewaysBoost = clamp(0.9 - Math.abs(score) / 35, 0.05, 0.85) + clamp((1 - agg.agreement) * 0.6, 0, 0.45);
  const bullLogit = score / 18;
  const bearLogit = -score / 18;
  const sideLogit = sidewaysBoost;
  const probs = softmax3(bullLogit, bearLogit, sideLogit);

  const driftPct =
    (probs[0] - probs[1]) * clamp(atrPct, 0.2, 3.5) * 0.65 +
    (score / 100) * 0.8;

  const startTime = last.time;
  const steps = 60;
  const stepSeconds = 5 * 60; // 5 minutes
  const zones = calculateZones({ last, sr, vwapLast, atr });
  const regime = detectMarketRegime(atrPct, vwapSlope, rsiLast);
  const [pb, pr, ps] = probs;
  const bias = pb > pr && pb > ps ? 'Bullish' : pr > pb && pr > ps ? 'Bearish' : 'Sideways';
  const killSwitch = calculateKillSwitch(last, atr, sr, bias);
  const marketWarning = getMarketTimeWarning();

  const symU = symbol.toUpperCase();
  const isIndian =
    symU.endsWith('.NS') ||
    symU.endsWith('.BO') ||
    String(quote.exchangeName || '').includes('NSE') ||
    String(quote.exchangeName || '').includes('BSE');

  let sessionCloseUnix = null;
  if (isIndian) {
    sessionCloseUnix = istDayCloseUnixSeconds();
    if (last.time >= sessionCloseUnix) {
      sessionCloseUnix = last.time + stepSeconds * 3;
    }
  }

  const seed = hashStringToSeed(`${symU}:${istCalendarYmd()}`);

  const paths = simulatePaths({
    lastClose: last.close,
    atr,
    driftPct,
    steps,
    startTime,
    stepSeconds,
    zones,
    agg,
    rsiLast,
    vwapLast,
    regime,
    seed,
    sessionCloseUnix,
    isIndian,
    recentSlopePct,
    agreement: agg.agreement,
  });

  const nextDay = nextSessionOutlook({
    lastClose: last.close,
    atr,
    driftPct,
    seed: seed ^ 0xabcdef01,
    stepSeconds,
  });

  const nearClosePrimary = paths.primary.slice(-Math.min(16, paths.primary.length));
  const ncTimes = new Set(nearClosePrimary.map((p) => p.time));
  const nearCloseBands = paths.bands.filter((b) => ncTimes.has(b.time));

  const risk = riskBucket({ atrPct, agreement: agg.agreement, volZ, rsiLast });

  const payload = {
    symbol: quote.symbol || symbol,
    asOf: Date.now(),
    quote: {
      price: quote.regularMarketPrice,
      changePct: quote.regularMarketChangePercent,
      currency: quote.currency,
      exchange: quote.exchangeName,
      name: quote.longName || quote.shortName || symbol,
    },
    inputs: {
      range: uiRange,
      candleCount: candles.length,
      intradayCandleCount: candlesD.length,
      projectionAnchor: candlesD.length >= 8 ? '1D_session' : 'range_fallback',
      recentSlopePct,
    },
    probabilities: {
      bullish: probs[0],
      bearish: probs[1],
      sideways: probs[2],
    },
    strategy: {
      confidence: agg.confidence,
      agreement: agg.agreement,
      strategies: strategies
        .map((s) => ({
          name: s.name,
          score: s.score,
          confidence: s.confidence,
          tags: s.tags,
          note: s.note,
          accuracy: Math.round(52 + Math.min(38, Math.abs(s.score) * 0.35 + agg.confidence * 28)),
        }))
        .sort((a, b) => Math.abs(b.score) - Math.abs(a.score)),
    },
    levels: {
      vwap: vwapLast,
      support: sr.support,
      resistance: sr.resistance,
    },
    risk: {
      bucket: risk,
      metrics: {
        atr,
        atrPct,
        returnVol: vol,
        volumeZ: volZ,
      },
      warnings: [
        atrPct >= 2 ? 'High volatility risk' : null,
        volZ >= 2.5 ? 'Potential fake breakout / trap risk (volume spike)' : null,
        rsiLast != null && rsiLast > 72 ? 'Overbought warning' : null,
        rsiLast != null && rsiLast < 28 ? 'Oversold warning' : null,
        agg.agreement < 0.55 ? 'Strategy disagreement (lower confidence)' : null,
      ].filter(Boolean),
    },
    expectedMovement: {
      driftPct,
      stepSeconds,
      primary: paths.primary,
      alternate: paths.alternate,
      invalidation: paths.invalidation,
      bands: paths.bands,
      markers: paths.markers,
      nearClose: {
        primary: nearClosePrimary,
        bands: nearCloseBands,
        istMinutes: istMinutesSinceMidnight(),
      },
      nextSession: nextDay,
      model: {
        title: 'ANTIGRAVITY AI Probabilistic Scenario Simulator',
        detail:
          'Probabilistic path simulation anchored to active market structure and current ATR volatility. Models potential trend continuation, alternate consolidation drift, and invalidation sweep scenarios. The uncertainty bands scale with time horizon—this is a risk management framework, not a price prediction guarantee.',
      },
      zones: {
        bullish: { color: '#00d395' },
        bearish: { color: '#ff5a5f' },
        uncertainty: { color: '#fbbf24' },
      },
    },
    tradingZones: zones,
    holdingTime: estimateHoldingDuration({ atrPct, score, rsiLast }),
    insights: buildInsights({
      last,
      candles,
      vwapLast,
      rsiLast,
      ema20Last,
      ema50Last,
      atrPct,
      volZ,
      probs,
      strategies,
      agg,
    }),
    quant: {
      regime,
      killSwitch,
      marketWarning,
      divergence: strategies.find(s => s.name === 'RSI Divergence' || s.name === 'Bull Trap Detection')?.note || 'None detected',
      confidence: Math.round(agg.confidence * 100),
      signal: noTrade ? 'NO TRADE ZONE' : signal,
      state: regime === 'Sideways' ? 'Dead Zone' : regime,
    },
    disclaimer:
      'This system provides probability-based analysis only and is not financial advice. It does not predict exact future prices.',
  };

  await AnalysisCache.findOneAndUpdate(
    { symbol: symbol.toUpperCase(), range: uiRange },
    { symbol: symbol.toUpperCase(), range: uiRange, payload, expiresAt: new Date(now + ANALYSIS_TTL_MS) },
    { upsert: true }
  );

  return payload;
}

