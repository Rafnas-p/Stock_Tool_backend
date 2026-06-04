import { getCache, setCache } from '../utils/memoryCache.js';
import { getHistory, getStockQuote } from './stockService.js';
import {
  calcVWAP, calcATR, calcIndicators, detectVolumeSpikes, swingLevels, mean, stddev,
} from './analysis/features.js';
import { emaSeries, rsiSeries, volumeSmaSeries, bollingerBands } from '../utils/indicators.js';
import { istMinutesSinceMidnight } from '../utils/marketTime.js';

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function lastFinite(arr) { for (let i = arr.length - 1; i >= 0; i--) { if (arr[i] != null && Number.isFinite(arr[i])) return arr[i]; } return null; }

// ─── Context Builder ──────────────────────────────────────────────────────────
async function buildContext(symbol) {
  const [quote, oneD, fiveD, oneM] = await Promise.all([
    getStockQuote(symbol),
    getHistory(symbol, '1D').catch(() => ({ candles: [] })),
    getHistory(symbol, '1W').catch(() => ({ candles: [] })),
    getHistory(symbol, '1M').catch(() => ({ candles: [] })),
  ]);

  const intra = oneD.candles || [];
  const daily = (oneM.candles || []);
  const weekly = (fiveD.candles || []);
  const allBars = daily.length > 10 ? daily : weekly;

  if (!allBars.length && !intra.length) return null;

  const closes = allBars.map(c => c.close);
  const vols = allBars.map(c => c.volume ?? 0);
  const intraCloses = intra.map(c => c.close);
  const intraVols = intra.map(c => c.volume ?? 0);

  const vwap = calcVWAP(intra.length ? intra : allBars);
  const ind = calcIndicators(allBars);
  const { atr, series: atrSeries } = calcATR(allBars, 14);
  const bb = bollingerBands(closes.length >= 20 ? closes : intraCloses, 20, 2);
  const volSma = volumeSmaSeries(vols.length >= 20 ? vols : intraVols, 20);
  const volInfo = detectVolumeSpikes(intra.length ? intra : allBars, 80);
  const sr = swingLevels(allBars.length >= 15 ? allBars : intra, 3);

  const lastIntra = intra.at(-1);
  const lastDaily = allBars.at(-1);
  const last = lastIntra || lastDaily || {};
  const currentVol = (intra.at(-1)?.volume ?? lastDaily?.volume ?? 0);
  const volZ = volInfo.std > 0 ? (currentVol - volInfo.mean) / volInfo.std : 0;
  const atrPct = last.close ? (atr / last.close) * 100 : 0;

  const istMin = istMinutesSinceMidnight();
  const now = new Date();
  const dayOfWeek = now.getDay();

  // Compute some derived arrays for rule evaluation
  const intraVwap = calcVWAP(intra);
  const intraRsi = intraCloses.length >= 15 ? rsiSeries(intraCloses, 14) : [];
  const intraEma20 = emaSeries(intraCloses, 20);

  return {
    intra, daily: allBars, weekly, quote,
    last, prevBar: allBars.at(-2) || intra.at(-2) || {},
    vwap, vwapLast: lastFinite(vwap), intraVwap, intraVwapLast: lastFinite(intraVwap),
    rsi: ind.rsi, rsiLast: lastFinite(ind.rsi),
    intraRsi, intraRsiLast: lastFinite(intraRsi),
    ema20: ind.ema20, ema20Last: lastFinite(ind.ema20),
    ema50: ind.ema50, ema50Last: lastFinite(ind.ema50),
    ema200: ind.ema200, ema200Last: lastFinite(ind.ema200),
    intraEma20, intraEma20Last: lastFinite(intraEma20),
    macd: ind.macd,
    bb, atr, atrPct, atrSeries,
    volSma, volZ, volInfo, currentVol,
    sr, closes, vols,
    istMin, dayOfWeek,
    prevClose: quote.regularMarketPreviousClose || lastDaily?.close || last.close,
    open: quote.regularMarketOpen || intra[0]?.open || lastDaily?.open || last.open,
    dayHigh: quote.regularMarketDayHigh || Math.max(...(intra.map(c => c.high).filter(Boolean))),
    dayLow: quote.regularMarketDayLow || Math.min(...(intra.map(c => c.low).filter(Boolean))),
    w52High: quote.fiftyTwoWeekHigh,
    w52Low: quote.fiftyTwoWeekLow,
    price: last.close || quote.regularMarketPrice,
  };
}

// ─── Rule Result Helper ───────────────────────────────────────────────────────
function result(detected, confidence, probability, signals, report, bias = 'neutral') {
  return { detected, confidence: Math.round(clamp(confidence, 0, 100)), probability: Math.round(clamp(probability, 0, 100)), signals: signals || [], report: report || '', bias };
}
function notDetected() { return { detected: false }; }

// ─── RULE DEFINITIONS ─────────────────────────────────────────────────────────
const RULES = [];

function rule(id, group, groupName, name, tags, weight, evaluate) {
  RULES.push({ id, group, groupName, name, tags, weight, evaluate });
}

// ═══════════════════════════════════════════════════════════════════════════════
// GROUP A: Volume-Price Patterns (8)
// ═══════════════════════════════════════════════════════════════════════════════
rule('A1', 'A', 'Volume-Price Patterns', 'Volume-Price Accumulation (proxy)', ['bullish'], 1.2, (c) => {
  const priceUp = c.last.close > c.prevBar.close;
  const volUp = c.volZ > 1.0;
  const aboveVwap = c.vwapLast && c.last.close > c.vwapLast;
  const rsiRising = c.rsiLast > 50;
  if (priceUp && volUp && aboveVwap && rsiRising)
    return result(true, 65 + c.volZ * 8, 72, ['Price up', 'Volume above avg', 'Above VWAP', 'RSI bullish'],
      'Volume-price accumulation pattern detected. Price rising on increasing volume above VWAP suggests sustained buying interest.', 'bullish');
  return notDetected();
});

rule('A2', 'A', 'Volume-Price Patterns', 'Stealth Accumulation (proxy)', ['bullish'], 1.0, (c) => {
  const priceFlat = Math.abs(c.last.close - c.prevBar.close) / c.prevBar.close < 0.003;
  const volRising = c.volZ > 0.5 && c.volZ < 2.0;
  if (priceFlat && volRising)
    return result(true, 55, 65, ['Price flat', 'Volume quietly rising'],
      'Stealth accumulation pattern: price holding flat while volume quietly increases. Often precedes breakout moves.', 'bullish');
  return notDetected();
});

rule('A3', 'A', 'Volume-Price Patterns', 'Volume-Price Distribution (proxy)', ['bearish'], 1.2, (c) => {
  const priceFlat = Math.abs(c.last.close - c.prevBar.close) / c.prevBar.close < 0.005;
  const hugeVol = c.volZ > 2.0;
  const failedBreakout = c.sr.resistance?.[0] && c.last.close < c.sr.resistance[0].price;
  if (priceFlat && hugeVol && failedBreakout)
    return result(true, 70, 30, ['Price stagnant', 'Huge volume', 'Failed to break resistance'],
      'Distribution pattern: heavy volume but price not advancing. Suggests large players selling into strength.', 'bearish');
  return notDetected();
});

rule('A4', 'A', 'Volume-Price Patterns', 'Aggressive Buying Sequence', ['bullish'], 1.3, (c) => {
  if (!c.intra.length || c.intra.length < 8) return notDetected();
  const recent = c.intra.slice(-8);
  const greenAboveVwap = recent.filter((bar, i) => bar.close > bar.open && c.intraVwap[c.intra.length - 8 + i] && bar.close > c.intraVwap[c.intra.length - 8 + i]).length;
  if (greenAboveVwap >= 4)
    return result(true, 60 + greenAboveVwap * 5, 70, [`${greenAboveVwap} green candles above VWAP`],
      `Aggressive buying: ${greenAboveVwap} of last 8 candles are green and above VWAP. Strong sustained buying pressure.`, 'bullish');
  return notDetected();
});

rule('A5', 'A', 'Volume-Price Patterns', 'Aggressive Selling Sequence', ['bearish'], 1.3, (c) => {
  if (!c.intra.length || c.intra.length < 8) return notDetected();
  const recent = c.intra.slice(-8);
  const redBelowVwap = recent.filter((bar, i) => bar.close < bar.open && c.intraVwap[c.intra.length - 8 + i] && bar.close < c.intraVwap[c.intra.length - 8 + i]).length;
  if (redBelowVwap >= 4)
    return result(true, 60 + redBelowVwap * 5, 28, [`${redBelowVwap} red candles below VWAP`],
      `Aggressive selling: ${redBelowVwap} of last 8 candles are red and below VWAP. Strong sustained selling pressure.`, 'bearish');
  return notDetected();
});

rule('A6', 'A', 'Volume-Price Patterns', 'Volume Absorption (proxy)', ['bullish'], 1.1, (c) => {
  const bigRange = c.last.high - c.last.low;
  const smallBody = Math.abs(c.last.close - c.last.open);
  const highVol = c.volZ > 1.5;
  if (bigRange > 0 && smallBody / bigRange < 0.3 && highVol && c.last.close > c.last.open)
    return result(true, 65, 68, ['Wide range', 'Small body', 'High volume', 'Close near high'],
      'Absorption pattern: wide range candle with small body and high volume. Selling was absorbed by buyers.', 'bullish');
  return notDetected();
});

rule('A7', 'A', 'Volume-Price Patterns', 'Price Compression with Volume Build', ['neutral'], 0.9, (c) => {
  if (c.closes.length < 10) return notDetected();
  const recent = c.closes.slice(-10);
  const range = (Math.max(...recent) - Math.min(...recent)) / mean(recent) * 100;
  const volBuild = c.vols.slice(-5).some((v, i) => c.volSma[c.volSma.length - 5 + i] && v > c.volSma[c.volSma.length - 5 + i] * 1.1);
  if (range < 1.0 && volBuild)
    return result(true, 60, 55, ['Price compressed (< 1% range)', 'Volume building'],
      'Price compression with volume buildup. A breakout is likely imminent -- direction TBD.', 'neutral');
  return notDetected();
});

rule('A8', 'A', 'Volume-Price Patterns', 'Breakout Volume Confirmation', ['bullish'], 1.2, (c) => {
  const r = c.sr.resistance?.[0]?.price;
  if (!r) return notDetected();
  if (c.last.close > r && c.volZ > 1.5)
    return result(true, 75, 78, ['Price above resistance', `Volume ${c.volZ.toFixed(1)}x above avg`],
      `Breakout confirmed: price broke above resistance (${r.toFixed(2)}) with ${c.volZ.toFixed(1)}x normal volume.`, 'bullish');
  return notDetected();
});

// ═══════════════════════════════════════════════════════════════════════════════
// GROUP B: Liquidity Trap Patterns (8)
// ═══════════════════════════════════════════════════════════════════════════════
rule('B1', 'B', 'Liquidity Traps', 'Morning Bull Trap (9:15-9:30)', ['bearish', 'trap'], 1.4, (c) => {
  if (!c.intra.length || c.intra.length < 6) return notDetected();
  const early = c.intra.slice(0, 3);
  const earlyHigh = Math.max(...early.map(x => x.high));
  const earlyBreakAbove = c.prevBar.high && earlyHigh > c.prevBar.high;
  const currentBelowVwap = c.intraVwapLast && c.last.close < c.intraVwapLast;
  if (earlyBreakAbove && currentBelowVwap && c.istMin > 45)
    return result(true, 72, 30, ['Early spike broke prev high', 'Now below VWAP'],
      'Morning bull trap: price spiked above previous high in first 15-30 min then fell below VWAP. Morning liquidity sweep completed.', 'bearish');
  return notDetected();
});

rule('B2', 'B', 'Liquidity Traps', 'Morning Bear Trap (9:15-9:30)', ['bullish', 'trap'], 1.4, (c) => {
  if (!c.intra.length || c.intra.length < 6) return notDetected();
  const early = c.intra.slice(0, 3);
  const earlyLow = Math.min(...early.map(x => x.low));
  const gapDown = c.open < c.prevClose * 0.997;
  const brokeLow = c.prevBar.low && earlyLow < c.prevBar.low;
  const reclaimedVwap = c.intraVwapLast && c.last.close > c.intraVwapLast;
  if (gapDown && brokeLow && reclaimedVwap && c.istMin > 45)
    return result(true, 72, 72, ['Gap down', 'Broke prev low', 'Reclaimed VWAP'],
      'Bear trap detected: gap down, broke previous low, then reclaimed VWAP. Short covering rally expected.', 'bullish');
  return notDetected();
});

rule('B3', 'B', 'Liquidity Traps', 'Opening Range Failure', ['trap'], 1.1, (c) => {
  if (!c.intra.length || c.intra.length < 6) return notDetected();
  const orCandles = c.intra.slice(0, 3);
  const orHigh = Math.max(...orCandles.map(x => x.high));
  const orLow = Math.min(...orCandles.map(x => x.low));
  const brokeUp = c.intra.some((bar, i) => i > 2 && bar.high > orHigh);
  const nowBelow = c.last.close < orLow;
  if (brokeUp && nowBelow)
    return result(true, 68, 32, ['Broke above OR high', 'Now below OR low'],
      'Opening range failure: price broke above the first 15-min range but reversed below it. Trap confirmed.', 'bearish');
  return notDetected();
});

rule('B4', 'B', 'Liquidity Traps', 'False Breakout (High Volume Rejection)', ['bearish', 'trap'], 1.3, (c) => {
  const r = c.sr.resistance?.[0]?.price;
  if (!r) return notDetected();
  const prev = c.prevBar;
  if (prev.high > r && c.last.close < r && c.volZ > 1.0)
    return result(true, 70, 28, ['Broke resistance', 'Closed below', 'High volume rejection'],
      `False breakout: price broke above ${r.toFixed(2)} on high volume but closed below. Bearish signal.`, 'bearish');
  return notDetected();
});

rule('B5', 'B', 'Liquidity Traps', 'Liquidity Sweep Below Support', ['bullish'], 1.3, (c) => {
  const s = c.sr.support?.[c.sr.support.length - 1]?.price;
  if (!s) return notDetected();
  if (c.prevBar.low < s && c.last.close > s)
    return result(true, 75, 72, ['Swept below support', 'Recovered above'],
      `Bullish liquidity sweep: price dipped below support (${s.toFixed(2)}) then recovered. Stop losses triggered and buyers stepped in.`, 'bullish');
  return notDetected();
});

rule('B6', 'B', 'Liquidity Traps', 'Liquidity Sweep Above Resistance', ['bearish'], 1.3, (c) => {
  const r = c.sr.resistance?.[0]?.price;
  if (!r) return notDetected();
  if (c.prevBar.high > r && c.last.close < r)
    return result(true, 75, 28, ['Swept above resistance', 'Closed below'],
      `Bearish liquidity sweep: price grabbed above ${r.toFixed(2)} then closed below. Sellers trapped longs.`, 'bearish');
  return notDetected();
});

rule('B7', 'B', 'Liquidity Traps', 'Stop Hunt Below Round Number', ['bullish', 'trap'], 1.0, (c) => {
  const round = Math.round(c.last.close / 50) * 50;
  const dipBelow = c.last.low < round && c.last.close > round;
  if (dipBelow && c.volZ > 0.8)
    return result(true, 60, 65, [`Dipped below ${round}`, 'Recovered'],
      `Stop hunt: price dipped below round number ${round} triggering stops, then recovered.`, 'bullish');
  return notDetected();
});

rule('B8', 'B', 'Liquidity Traps', 'VWAP Trap', ['trap'], 1.1, (c) => {
  if (!c.intraVwapLast) return notDetected();
  const crosses = c.intra.slice(-10).filter((bar, i) => {
    const idx = c.intra.length - 10 + i;
    const vwap = c.intraVwap[idx];
    if (!vwap || idx < 1) return false;
    const prevVwap = c.intraVwap[idx - 1];
    return (c.intra[idx - 1].close < prevVwap && bar.close > vwap) || (c.intra[idx - 1].close > prevVwap && bar.close < vwap);
  });
  if (crosses.length >= 3)
    return result(true, 55, 50, [`${crosses.length} VWAP crosses in recent bars`],
      'VWAP trap: price crossing VWAP multiple times indicates choppy, trap-prone conditions. Avoid directional trades.', 'neutral');
  return notDetected();
});

// ═══════════════════════════════════════════════════════════════════════════════
// GROUP C: Intraday Reversal Patterns (8)
// ═══════════════════════════════════════════════════════════════════════════════
rule('C1', 'C', 'Intraday Reversals', 'V-Shaped Recovery', ['bullish'], 1.3, (c) => {
  if (!c.intra.length || c.intra.length < 10) return notDetected();
  const first = c.intra.slice(0, Math.floor(c.intra.length * 0.3));
  const trough = Math.min(...first.map(x => x.low));
  const dropPct = ((trough - c.open) / c.open) * 100;
  const recovery = ((c.last.close - trough) / trough) * 100;
  if (dropPct < -0.4 && recovery > 0.6 && c.last.close > c.open * 0.998)
    return result(true, 65 + recovery * 10, 72, [`Drop: ${dropPct.toFixed(1)}%`, `Recovery: +${recovery.toFixed(1)}%`],
      `V-shaped recovery: morning crash of ${dropPct.toFixed(1)}% followed by ${recovery.toFixed(1)}% recovery. Closing near day's high possible.`, 'bullish');
  return notDetected();
});

rule('C2', 'C', 'Intraday Reversals', 'V-Reversal Down', ['bearish'], 1.3, (c) => {
  if (!c.intra.length || c.intra.length < 10) return notDetected();
  const first = c.intra.slice(0, Math.floor(c.intra.length * 0.3));
  const peak = Math.max(...first.map(x => x.high));
  const rallyPct = ((peak - c.open) / c.open) * 100;
  const collapse = ((c.last.close - peak) / peak) * 100;
  if (rallyPct > 0.4 && collapse < -0.5)
    return result(true, 65 + Math.abs(collapse) * 10, 28, [`Rally: +${rallyPct.toFixed(1)}%`, `Collapse: ${collapse.toFixed(1)}%`],
      `V-reversal down: morning rally of ${rallyPct.toFixed(1)}% followed by ${collapse.toFixed(1)}% collapse. Bearish afternoon.`, 'bearish');
  return notDetected();
});

rule('C3', 'C', 'Intraday Reversals', 'VWAP Reclaim', ['bullish'], 1.2, (c) => {
  if (!c.intraVwapLast || c.intra.length < 10) return notDetected();
  const midIdx = Math.floor(c.intra.length / 2);
  const wasBelowVwap = c.intra[midIdx]?.close < c.intraVwap[midIdx];
  const nowAbove = c.last.close > c.intraVwapLast;
  const volIncreasing = c.intra.slice(-5).some((bar, i) => {
    const idx = c.intra.length - 5 + i;
    return c.volSma[idx] && bar.volume > c.volSma[idx];
  });
  if (wasBelowVwap && nowAbove && volIncreasing)
    return result(true, 70, 72, ['Was below VWAP', 'Reclaimed VWAP', 'Volume increasing'],
      'VWAP reclaim: price was below VWAP and has reclaimed it with increasing volume. Bullish reversal signal.', 'bullish');
  return notDetected();
});

rule('C4', 'C', 'Intraday Reversals', 'VWAP Breakdown', ['bearish'], 1.2, (c) => {
  if (!c.intraVwapLast || c.intra.length < 10) return notDetected();
  const midIdx = Math.floor(c.intra.length / 2);
  const wasAboveVwap = c.intra[midIdx]?.close > c.intraVwap[midIdx];
  const nowBelow = c.last.close < c.intraVwapLast;
  if (wasAboveVwap && nowBelow)
    return result(true, 70, 28, ['Was above VWAP', 'Broke below VWAP'],
      'VWAP breakdown: price was above VWAP and has broken below it. Bearish reversal signal.', 'bearish');
  return notDetected();
});

rule('C5', 'C', 'Intraday Reversals', 'Power Hour Recovery (14:30+)', ['bullish'], 1.1, (c) => {
  if (c.istMin < 330 || !c.intra.length) return notDetected();
  const lateBars = c.intra.filter((_, i) => {
    const t = c.intra[i].time;
    const d = new Date(t * 1000);
    const m = d.getUTCHours() * 60 + d.getUTCMinutes();
    return m >= 330;
  });
  if (lateBars.length < 2) return notDetected();
  const lateStart = lateBars[0].close;
  const lateEnd = lateBars.at(-1).close;
  const lateMove = ((lateEnd - lateStart) / lateStart) * 100;
  if (lateMove > 0.3)
    return result(true, 60 + lateMove * 15, 70, [`Power hour move: +${lateMove.toFixed(2)}%`],
      `Power hour recovery: strong buying after 2:30 PM with +${lateMove.toFixed(2)}% move. Institutional end-of-day positioning.`, 'bullish');
  return notDetected();
});

rule('C6', 'C', 'Intraday Reversals', 'Double Bottom Intraday', ['bullish'], 1.0, (c) => {
  if (c.intra.length < 15) return notDetected();
  const lows = c.intra.map(x => x.low);
  const minLow = Math.min(...lows);
  const touches = lows.filter(l => Math.abs(l - minLow) / minLow < 0.002).length;
  const recovery = ((c.last.close - minLow) / minLow) * 100;
  if (touches >= 2 && recovery > 0.4)
    return result(true, 65, 68, [`Double bottom at ${minLow.toFixed(2)}`, `Recovery: +${recovery.toFixed(2)}%`],
      `Double bottom pattern: price tested ${minLow.toFixed(2)} twice and recovered. Bullish reversal.`, 'bullish');
  return notDetected();
});

rule('C7', 'C', 'Intraday Reversals', 'Double Top Intraday', ['bearish'], 1.0, (c) => {
  if (c.intra.length < 15) return notDetected();
  const highs = c.intra.map(x => x.high);
  const maxHigh = Math.max(...highs);
  const touches = highs.filter(h => Math.abs(h - maxHigh) / maxHigh < 0.002).length;
  const decline = ((maxHigh - c.last.close) / maxHigh) * 100;
  if (touches >= 2 && decline > 0.4)
    return result(true, 65, 32, [`Double top at ${maxHigh.toFixed(2)}`, `Decline: -${decline.toFixed(2)}%`],
      `Double top pattern: price tested ${maxHigh.toFixed(2)} twice and declined. Bearish reversal.`, 'bearish');
  return notDetected();
});

rule('C8', 'C', 'Intraday Reversals', 'Failed Breakdown Recovery', ['bullish'], 1.1, (c) => {
  if (c.intra.length < 8) return notDetected();
  const lows = c.intra.slice(0, Math.floor(c.intra.length * 0.6)).map(x => x.low);
  const minLow = Math.min(...lows);
  const brokeDown = c.intra.slice(Math.floor(c.intra.length * 0.6)).some(bar => bar.low < minLow);
  const recovered = c.last.close > mean(c.intra.slice(-3).map(x => x.close));
  if (brokeDown && recovered)
    return result(true, 62, 68, ['Failed breakdown', 'Price recovered'],
      'Failed breakdown: price broke below intraday support but buyers absorbed selling and price recovered.', 'bullish');
  return notDetected();
});

// ═══════════════════════════════════════════════════════════════════════════════
// GROUP D: Trend/Range Classification (7)
// ═══════════════════════════════════════════════════════════════════════════════
rule('D1', 'D', 'Trend/Range', 'Bull Trend Day', ['bullish'], 1.2, (c) => {
  if (c.intra.length < 10) return notDetected();
  const aboveVwapCount = c.intra.filter((bar, i) => c.intraVwap[i] && bar.close > c.intraVwap[i]).length;
  const pctAbove = aboveVwapCount / c.intra.length;
  const totalMove = ((c.last.close - c.open) / c.open) * 100;
  const hh = c.intra.slice(1).some((bar, i) => bar.high > c.intra[i].high);
  if (pctAbove > 0.75 && totalMove > 0.5 && hh)
    return result(true, 75, 78, [`${Math.round(pctAbove * 100)}% bars above VWAP`, `Move: +${totalMove.toFixed(2)}%`],
      'Bull trend day: price stayed above VWAP most of the day with higher highs. Avoid short selling today.', 'bullish');
  return notDetected();
});

rule('D2', 'D', 'Trend/Range', 'Bear Trend Day', ['bearish'], 1.2, (c) => {
  if (c.intra.length < 10) return notDetected();
  const belowVwapCount = c.intra.filter((bar, i) => c.intraVwap[i] && bar.close < c.intraVwap[i]).length;
  const pctBelow = belowVwapCount / c.intra.length;
  const totalMove = ((c.last.close - c.open) / c.open) * 100;
  if (pctBelow > 0.75 && totalMove < -0.5)
    return result(true, 75, 22, [`${Math.round(pctBelow * 100)}% bars below VWAP`, `Move: ${totalMove.toFixed(2)}%`],
      'Bear trend day: price stayed below VWAP most of the day. Avoid long positions today.', 'bearish');
  return notDetected();
});

rule('D3', 'D', 'Trend/Range', 'Double Trend Day', ['neutral'], 0.8, (c) => {
  if (c.intra.length < 20) return notDetected();
  const firstHalf = c.intra.slice(0, Math.floor(c.intra.length / 2));
  const secondHalf = c.intra.slice(Math.floor(c.intra.length / 2));
  const fhMove = ((firstHalf.at(-1).close - firstHalf[0].open) / firstHalf[0].open) * 100;
  const shMove = ((secondHalf.at(-1).close - secondHalf[0].open) / secondHalf[0].open) * 100;
  if (Math.abs(fhMove) > 0.3 && Math.abs(shMove) > 0.3 && Math.sign(fhMove) === Math.sign(shMove) && Math.abs(shMove) < Math.abs(fhMove) * 0.5)
    return result(true, 55, fhMove > 0 ? 65 : 35, ['AM trend', 'Midday consolidation', 'Trend continuation'],
      `Double trend: ${fhMove > 0 ? 'bullish' : 'bearish'} morning trend, midday pause, then continuation.`, fhMove > 0 ? 'bullish' : 'bearish');
  return notDetected();
});

rule('D4', 'D', 'Trend/Range', 'Range Day', ['neutral'], 0.8, (c) => {
  const range = c.dayHigh && c.dayLow ? ((c.dayHigh - c.dayLow) / c.prevClose * 100) : 0;
  const totalMove = Math.abs((c.last.close - c.open) / c.open * 100);
  if (range < 0.8 && totalMove < 0.3 && c.atrPct < 1.0)
    return result(true, 70, 50, [`Range: ${range.toFixed(2)}%`, `Move: ${totalMove.toFixed(2)}%`],
      `Range day: narrow ${range.toFixed(2)}% range with minimal directional move. Avoid trend-following strategies.`, 'neutral');
  return notDetected();
});

rule('D5', 'D', 'Trend/Range', 'Inside Day', ['neutral'], 0.9, (c) => {
  if (!c.prevBar.high || !c.prevBar.low) return notDetected();
  if (c.dayHigh < c.prevBar.high && c.dayLow > c.prevBar.low)
    return result(true, 75, 50, ['Inside previous day range'],
      'Inside day: today\'s range is within yesterday\'s range. Compression before expansion -- watch for breakout tomorrow.', 'neutral');
  return notDetected();
});

rule('D6', 'D', 'Trend/Range', 'Narrow Range Compression', ['neutral'], 0.9, (c) => {
  if (c.daily.length < 5) return notDetected();
  const ranges = c.daily.slice(-5).map(d => (d.high - d.low) / d.close * 100);
  const avgRange = mean(ranges);
  const todayRange = ranges.at(-1);
  if (todayRange < avgRange * 0.5)
    return result(true, 65, 50, [`Today range: ${todayRange.toFixed(2)}%`, `Avg: ${avgRange.toFixed(2)}%`],
      `Narrow range compression: today's range is ${((1 - todayRange / avgRange) * 100).toFixed(0)}% below average. Volatility expansion likely soon.`, 'neutral');
  return notDetected();
});

rule('D7', 'D', 'Trend/Range', 'Expansion Day', ['neutral'], 1.0, (c) => {
  const range = c.dayHigh && c.dayLow ? ((c.dayHigh - c.dayLow) / c.prevClose * 100) : 0;
  if (range > 2.0)
    return result(true, 70, c.last.close > c.open ? 65 : 35, [`Range: ${range.toFixed(2)}%`, `ATR%: ${c.atrPct.toFixed(2)}`],
      `Expansion day: ${range.toFixed(2)}% range with significant directional move. High volatility environment.`, c.last.close > c.open ? 'bullish' : 'bearish');
  return notDetected();
});

// ═══════════════════════════════════════════════════════════════════════════════
// GROUP E: Market Context (5)
// ═══════════════════════════════════════════════════════════════════════════════
rule('E1', 'E', 'Market Context', 'Sector Leading Market', ['bullish'], 0.8, (c) => {
  const stockPct = ((c.last.close - c.prevClose) / c.prevClose) * 100;
  if (stockPct > 1.5)
    return result(true, 55, 65, [`Stock +${stockPct.toFixed(2)}%`, 'Outperforming'],
      'Stock significantly outperforming the broader market. Sector leadership potential.', 'bullish');
  return notDetected();
});

rule('E2', 'E', 'Market Context', 'Stock Lagging Market', ['bearish'], 0.8, (c) => {
  const stockPct = ((c.last.close - c.prevClose) / c.prevClose) * 100;
  if (stockPct < -1.5)
    return result(true, 55, 35, [`Stock ${stockPct.toFixed(2)}%`, 'Underperforming'],
      'Stock significantly underperforming. Relative weakness suggests caution.', 'bearish');
  return notDetected();
});

rule('E3', 'E', 'Market Context', 'Divergence from Index', ['neutral'], 0.7, (c) => {
  // Simple proxy: stock moving opposite to its typical correlation
  const stockPct = ((c.last.close - c.prevClose) / c.prevClose) * 100;
  if (Math.abs(stockPct) > 2.0)
    return result(true, 50, 50, [`Large move: ${stockPct.toFixed(2)}%`],
      'Stock showing unusual divergence from typical market movement. May indicate stock-specific catalyst.', 'neutral');
  return notDetected();
});

rule('E4', 'E', 'Market Context', 'Market Breadth Aligned', ['bullish'], 0.7, (c) => {
  const stockPct = ((c.last.close - c.prevClose) / c.prevClose) * 100;
  // Simple proxy: if most stocks in our universe are moving same direction
  if (Math.abs(stockPct) < 0.5) return notDetected();
  return result(true, 45, stockPct > 0 ? 60 : 40, ['Directional move detected'],
    `Stock moving ${stockPct > 0 ? 'up' : 'down'} with directional conviction.`, stockPct > 0 ? 'bullish' : 'bearish');
});

rule('E5', 'E', 'Market Context', 'Relative Strength', ['bullish'], 0.9, (c) => {
  const stockPct = ((c.last.close - c.prevClose) / c.prevClose) * 100;
  const rsiStrength = c.rsiLast > 60;
  if (stockPct > 0.5 && rsiStrength && c.last.close > (c.ema20Last || 0))
    return result(true, 60, 68, ['Positive move', 'RSI strong', 'Above EMA20'],
      'Relative strength: stock showing strength across multiple timeframes. Momentum continuation likely.', 'bullish');
  return notDetected();
});

// ═══════════════════════════════════════════════════════════════════════════════
// GROUP F: Breadth Signals (5)
// ═══════════════════════════════════════════════════════════════════════════════
rule('F1', 'F', 'Breadth Signals', 'Strong Volume Breadth', ['bullish'], 0.8, (c) => {
  if (c.intra.length < 20) return notDetected();
  const advBars = c.intra.filter(bar => bar.close > bar.open).length;
  if (advBars / c.intra.length > 0.7)
    return result(true, 60, 68, [`${advBars}/${c.intra.length} green bars`],
      `${Math.round(advBars / c.intra.length * 100)}% of intraday bars are green. Strong buying breadth.`, 'bullish');
  return notDetected();
});

rule('F2', 'F', 'Breadth Signals', 'Weak Breadth Divergence', ['bearish'], 0.9, (c) => {
  if (c.intra.length < 20) return notDetected();
  const priceUp = c.last.close > c.open;
  const advBars = c.intra.filter(bar => bar.close > bar.open).length;
  if (priceUp && advBars / c.intra.length < 0.35)
    return result(true, 60, 38, ['Price up but few green bars', 'Breadth divergence'],
      'Breadth divergence: price is up but majority of bars are red. Hidden weakness beneath surface strength.', 'bearish');
  return notDetected();
});

rule('F3', 'F', 'Breadth Signals', 'Breadth Expansion', ['bullish'], 0.8, (c) => {
  if (c.intra.length < 20) return notDetected();
  const first = c.intra.slice(0, Math.floor(c.intra.length / 2));
  const second = c.intra.slice(Math.floor(c.intra.length / 2));
  const fAdv = first.filter(b => b.close > b.open).length / first.length;
  const sAdv = second.filter(b => b.close > b.open).length / second.length;
  if (sAdv - fAdv > 0.2)
    return result(true, 55, 65, ['Breadth expanding in second half'],
      'Breadth expansion: buying participation increasing through the session. Bullish continuation signal.', 'bullish');
  return notDetected();
});

rule('F4', 'F', 'Breadth Signals', 'Breadth Contraction', ['bearish'], 0.8, (c) => {
  if (c.intra.length < 20) return notDetected();
  const first = c.intra.slice(0, Math.floor(c.intra.length / 2));
  const second = c.intra.slice(Math.floor(c.intra.length / 2));
  const fAdv = first.filter(b => b.close > b.open).length / first.length;
  const sAdv = second.filter(b => b.close > b.open).length / second.length;
  if (fAdv - sAdv > 0.2)
    return result(true, 55, 38, ['Breadth contracting'],
      'Breadth contraction: buying participation fading through the session. Momentum weakening.', 'bearish');
  return notDetected();
});

rule('F5', 'F', 'Breadth Signals', 'Hidden Strength', ['bullish'], 0.9, (c) => {
  const stockPct = ((c.last.close - c.prevClose) / c.prevClose) * 100;
  const range = c.dayHigh && c.dayLow ? (c.dayHigh - c.dayLow) / c.prevClose * 100 : 0;
  if (stockPct < -0.2 && stockPct > -0.8 && range > 1.5 && c.last.close > (c.dayHigh + c.dayLow) / 2)
    return result(true, 55, 62, ['Weak open', 'Recovered to upper half', 'Wide range'],
      'Hidden strength: stock opened weak but recovered to the upper half of a wide range. Buyers stepping in.', 'bullish');
  return notDetected();
});

// ═══════════════════════════════════════════════════════════════════════════════
// GROUP G: Volume Anomalies (10)
// ═══════════════════════════════════════════════════════════════════════════════
rule('G1', 'G', 'Volume Anomalies', 'Relative Volume Explosion', ['neutral'], 1.2, (c) => {
  if (c.volZ < 2.5) return notDetected();
  const bias = c.last.close > c.last.open ? 'bullish' : 'bearish';
  return result(true, 60 + c.volZ * 8, bias === 'bullish' ? 72 : 28,
    [`Volume Z-score: ${c.volZ.toFixed(1)}`, `${c.last.close > c.last.open ? 'Green' : 'Red'} candle`],
    `Volume explosion: ${c.volZ.toFixed(1)} standard deviations above average. ${bias === 'bullish' ? 'Bullish' : 'Bearish'} directional bias from candle color.`, bias);
});

rule('G2', 'G', 'Volume Anomalies', 'Opening Volume Shock', ['neutral'], 1.0, (c) => {
  if (c.intra.length < 3) return notDetected();
  const firstVol = c.intra[0].volume;
  const avgVol = mean(c.intra.slice(1).map(x => x.volume));
  if (avgVol > 0 && firstVol / avgVol > 3)
    return result(true, 65, 50, [`Opening vol ${((firstVol / avgVol) - 1).toFixed(0)}x above avg`],
      `Opening volume shock: first bar volume is ${(firstVol / avgVol).toFixed(1)}x the session average. High-conviction opening move.`, 'neutral');
  return notDetected();
});

rule('G3', 'G', 'Volume Anomalies', 'Closing Volume Spike', ['neutral'], 0.9, (c) => {
  if (c.intra.length < 10) return notDetected();
  const lastVol = c.intra.at(-1).volume;
  const avgVol = mean(c.intra.slice(0, -3).map(x => x.volume));
  if (avgVol > 0 && lastVol / avgVol > 2.5)
    return result(true, 60, c.last.close > c.last.open ? 65 : 35, [`Close vol spike`],
      'Closing volume spike: institutional end-of-day positioning detected.', c.last.close > c.last.open ? 'bullish' : 'bearish');
  return notDetected();
});

rule('G4', 'G', 'Volume Anomalies', 'Volume-Price Divergence (Bull Trap)', ['bearish'], 1.2, (c) => {
  const priceUp = c.last.close > c.prevBar.close;
  const volDown = c.last.volume < c.prevBar.volume * 0.7;
  if (priceUp && volDown)
    return result(true, 65, 32, ['Price rising', 'Volume declining'],
      'Volume-price divergence: price rising on declining volume. Classic bull trap signal -- move lacks conviction.', 'bearish');
  return notDetected();
});

rule('G5', 'G', 'Volume Anomalies', 'Dry Volume Compression', ['neutral'], 0.8, (c) => {
  if (c.volZ > -0.3) return notDetected();
  return result(true, 55, 50, [`Volume Z: ${c.volZ.toFixed(1)}`, 'Below average volume'],
    'Dry volume compression: volume significantly below average. Market waiting for catalyst -- breakout likely imminent.', 'neutral');
});

rule('G6', 'G', 'Volume Anomalies', 'Breakout Volume', ['bullish'], 1.3, (c) => {
  const r = c.sr.resistance?.[0]?.price;
  if (!r || c.last.close <= r || c.volZ < 1.5) return notDetected();
  return result(true, 75, 78, ['Above resistance', `Vol Z: ${c.volZ.toFixed(1)}`],
    `Breakout volume: price broke ${r.toFixed(2)} with ${c.volZ.toFixed(1)}x volume. High-probability breakout.`, 'bullish');
});

rule('G7', 'G', 'Volume Anomalies', 'Breakdown Volume', ['bearish'], 1.3, (c) => {
  const s = c.sr.support?.[c.sr.support.length - 1]?.price;
  if (!s || c.last.close >= s || c.volZ < 1.5) return notDetected();
  return result(true, 75, 22, ['Below support', `Vol Z: ${c.volZ.toFixed(1)}`],
    `Breakdown volume: price broke ${s.toFixed(2)} with ${c.volZ.toFixed(1)}x volume. High-probability breakdown.`, 'bearish');
});

rule('G8', 'G', 'Volume Anomalies', 'Repeated Volume at Level (Iceberg Proxy)', ['neutral'], 1.0, (c) => {
  if (c.intra.length < 15) return notDetected();
  const priceLevels = {};
  c.intra.forEach(bar => {
    const level = Math.round(bar.close * 10) / 10;
    if (!priceLevels[level]) priceLevels[level] = 0;
    priceLevels[level] += bar.volume;
  });
  const maxLevel = Object.entries(priceLevels).sort((a, b) => b[1] - a[1])[0];
  if (maxLevel && maxLevel[1] > mean(Object.values(priceLevels)) * 3)
    return result(true, 60, 50, [`Heavy volume cluster at ${maxLevel[0]}`],
      `Iceberg proxy: repeated heavy volume at price level ${maxLevel[0]}. Likely institutional order absorption zone.`, 'neutral');
  return notDetected();
});

rule('G9', 'G', 'Volume Anomalies', 'Volume Climax', ['neutral'], 1.1, (c) => {
  if (c.volZ < 3.0) return notDetected();
  const bias = c.last.close > c.last.open ? 'potential climax bottom' : 'potential climax top';
  return result(true, 70, 50, [`Extreme volume Z: ${c.volZ.toFixed(1)}`],
    `Volume climax: extreme ${c.volZ.toFixed(1)}x volume spike. Often marks a ${bias}. Watch for reversal.`, 'neutral');
});

rule('G10', 'G', 'Volume Anomalies', 'Unusual Activity Alert', ['neutral'], 1.0, (c) => {
  const bigMove = Math.abs((c.last.close - c.prevClose) / c.prevClose * 100) > 3;
  const bigVol = c.volZ > 2.0;
  if (bigMove && bigVol)
    return result(true, 70, 50, [`Move: ${((c.last.close - c.prevClose) / c.prevClose * 100).toFixed(2)}%`, `Vol Z: ${c.volZ.toFixed(1)}`],
      'Unusual activity: large price move with extreme volume. Possible news-driven or event-driven move.', 'neutral');
  return notDetected();
});

// ═══════════════════════════════════════════════════════════════════════════════
// GROUP H: Swing/Position Patterns (10)
// ═══════════════════════════════════════════════════════════════════════════════
rule('H1', 'H', 'Swing Patterns', 'Weekly Breakout', ['bullish'], 1.3, (c) => {
  if (c.daily.length < 6) return notDetected();
  const weekHighs = c.daily.slice(-6, -1).map(d => d.high);
  const weekHigh = Math.max(...weekHighs);
  if (c.last.close > weekHigh && c.volZ > 0.5)
    return result(true, 70, 72, [`Broke weekly high ${weekHigh.toFixed(2)}`],
      `Weekly breakout: price broke above 5-day high of ${weekHigh.toFixed(2)}. Bullish swing signal.`, 'bullish');
  return notDetected();
});

rule('H2', 'H', 'Swing Patterns', 'Monthly Breakout', ['bullish'], 1.4, (c) => {
  if (c.daily.length < 22) return notDetected();
  const monthHighs = c.daily.slice(-22, -1).map(d => d.high);
  const monthHigh = Math.max(...monthHighs);
  if (c.last.close > monthHigh)
    return result(true, 78, 75, [`Broke 20-day high ${monthHigh.toFixed(2)}`],
      `Monthly breakout: price broke above 20-day high of ${monthHigh.toFixed(2)}. Strong bullish swing signal.`, 'bullish');
  return notDetected();
});

rule('H3', 'H', 'Swing Patterns', 'Near 52-Week High', ['bullish'], 1.0, (c) => {
  if (!c.w52High) return notDetected();
  const distPct = ((c.w52High - c.last.close) / c.w52High) * 100;
  if (distPct < 3 && distPct >= 0)
    return result(true, 60 + (3 - distPct) * 10, 65, [`${distPct.toFixed(1)}% from 52W high ${c.w52High.toFixed(2)}`],
      `Near 52-week high: only ${distPct.toFixed(1)}% away. Breakout above ${c.w52High.toFixed(2)} would be significant.`, 'bullish');
  return notDetected();
});

rule('H4', 'H', 'Swing Patterns', 'Near 52-Week Low', ['bearish'], 1.0, (c) => {
  if (!c.w52Low) return notDetected();
  const distPct = ((c.last.close - c.w52Low) / c.w52Low) * 100;
  if (distPct < 3 && distPct >= 0)
    return result(true, 60 + (3 - distPct) * 10, 35, [`${distPct.toFixed(1)}% from 52W low ${c.w52Low.toFixed(2)}`],
      `Near 52-week low: only ${distPct.toFixed(1)}% away. Breakdown below ${c.w52Low.toFixed(2)} would be significant.`, 'bearish');
  return notDetected();
});

rule('H5', 'H', 'Swing Patterns', 'Ascending Triangle', ['bullish'], 1.1, (c) => {
  if (c.daily.length < 15) return notDetected();
  const recent = c.daily.slice(-15);
  const lows = recent.map(d => d.low);
  const highs = recent.map(d => d.high);
  const higherLows = lows.slice(-5).every((l, i) => i === 0 || l >= lows[lows.length - 5 + i - 1] * 0.998);
  const flatResistance = (Math.max(...highs.slice(-5)) - Math.min(...highs.slice(-5))) / mean(highs.slice(-5)) < 0.01;
  if (higherLows && flatResistance)
    return result(true, 65, 68, ['Higher lows', 'Flat resistance'],
      'Ascending triangle: higher lows compressing against flat resistance. Bullish breakout pattern.', 'bullish');
  return notDetected();
});

rule('H6', 'H', 'Swing Patterns', 'Descending Triangle', ['bearish'], 1.1, (c) => {
  if (c.daily.length < 15) return notDetected();
  const recent = c.daily.slice(-15);
  const lows = recent.map(d => d.low);
  const highs = recent.map(d => d.high);
  const lowerHighs = highs.slice(-5).every((h, i) => i === 0 || h <= highs[highs.length - 5 + i - 1] * 1.002);
  const flatSupport = (Math.max(...lows.slice(-5)) - Math.min(...lows.slice(-5))) / mean(lows.slice(-5)) < 0.01;
  if (lowerHighs && flatSupport)
    return result(true, 65, 32, ['Lower highs', 'Flat support'],
      'Descending triangle: lower highs compressing against flat support. Bearish breakdown pattern.', 'bearish');
  return notDetected();
});

rule('H7', 'H', 'Swing Patterns', 'Bull Flag', ['bullish'], 1.0, (c) => {
  if (c.daily.length < 10) return notDetected();
  const pole = c.daily.slice(-10, -5);
  const flag = c.daily.slice(-5);
  const poleMove = ((pole.at(-1).close - pole[0].open) / pole[0].open) * 100;
  const flagRange = (Math.max(...flag.map(d => d.high)) - Math.min(...flag.map(d => d.low))) / mean(flag.map(d => d.close)) * 100;
  if (poleMove > 3 && flagRange < 2)
    return result(true, 62, 68, [`Pole: +${poleMove.toFixed(1)}%`, `Flag range: ${flagRange.toFixed(1)}%`],
      `Bull flag: strong ${poleMove.toFixed(1)}% move followed by tight consolidation. Continuation pattern.`, 'bullish');
  return notDetected();
});

rule('H8', 'H', 'Swing Patterns', 'Bear Flag', ['bearish'], 1.0, (c) => {
  if (c.daily.length < 10) return notDetected();
  const pole = c.daily.slice(-10, -5);
  const flag = c.daily.slice(-5);
  const poleMove = ((pole.at(-1).close - pole[0].open) / pole[0].open) * 100;
  const flagRange = (Math.max(...flag.map(d => d.high)) - Math.min(...flag.map(d => d.low))) / mean(flag.map(d => d.close)) * 100;
  if (poleMove < -3 && flagRange < 2)
    return result(true, 62, 32, [`Pole: ${poleMove.toFixed(1)}%`, `Flag range: ${flagRange.toFixed(1)}%`],
      `Bear flag: strong ${poleMove.toFixed(1)}% decline followed by tight consolidation. Bearish continuation.`, 'bearish');
  return notDetected();
});

rule('H9', 'H', 'Swing Patterns', 'Momentum Continuation', ['bullish'], 0.9, (c) => {
  if (c.daily.length < 5) return notDetected();
  const last5 = c.daily.slice(-5);
  const greenDays = last5.filter(d => d.close > d.open).length;
  const avgMove = mean(last5.map(d => ((d.close - d.open) / d.open) * 100));
  if (greenDays >= 4 && avgMove > 0.3)
    return result(true, 60, 68, [`${greenDays}/5 green days`, `Avg move: +${avgMove.toFixed(2)}%`],
      `Momentum continuation: ${greenDays} of last 5 days green with +${avgMove.toFixed(2)}% average. Trend likely to continue.`, 'bullish');
  return notDetected();
});

rule('H10', 'H', 'Swing Patterns', 'Pullback Buy Zone', ['bullish'], 1.1, (c) => {
  if (!c.ema20Last || !c.ema50Last) return notDetected();
  const nearEma20 = Math.abs(c.last.close - c.ema20Last) / c.ema20Last < 0.005;
  const ema20Above50 = c.ema20Last > c.ema50Last;
  const rsiNotOversold = c.rsiLast > 40;
  if (nearEma20 && ema20Above50 && rsiNotOversold)
    return result(true, 65, 70, ['Near EMA20', 'EMA20 > EMA50', 'RSI healthy'],
      'Pullback buy zone: price pulled back to EMA20 in an uptrend with healthy RSI. Classic pullback entry.', 'bullish');
  return notDetected();
});

// ═══════════════════════════════════════════════════════════════════════════════
// GROUP I: Derivatives Proxy (8)
// ═══════════════════════════════════════════════════════════════════════════════
rule('I1', 'I', 'Derivatives Proxy', 'Short Covering Proxy', ['bullish'], 1.1, (c) => {
  if (c.intra.length < 10) return notDetected();
  const lateBars = c.intra.slice(Math.floor(c.intra.length * 0.7));
  const lateStart = lateBars[0]?.close;
  const lateEnd = lateBars.at(-1)?.close;
  const lateMove = lateStart ? ((lateEnd - lateStart) / lateStart) * 100 : 0;
  const volDeclining = lateBars.length > 2 && mean(lateBars.slice(-3).map(b => b.volume)) < mean(lateBars.slice(0, 3).map(b => b.volume)) * 0.7;
  if (lateMove > 0.4 && volDeclining)
    return result(true, 62, 70, [`Late rally: +${lateMove.toFixed(2)}%`, 'Volume declining (covering)'],
      `Short covering proxy: late-session rally on declining volume suggests shorts covering, not fresh buying.`, 'bullish');
  return notDetected();
});

rule('I2', 'I', 'Derivatives Proxy', 'Long Unwinding Proxy', ['bearish'], 1.0, (c) => {
  const priceDown = c.last.close < c.prevBar.close;
  const volDeclining = c.last.volume < c.prevBar.volume * 0.7;
  if (priceDown && volDeclining)
    return result(true, 55, 38, ['Price declining', 'Volume declining'],
      'Long unwinding proxy: price declining on lighter volume suggests longs exiting, not aggressive selling.', 'bearish');
  return notDetected();
});

rule('I3', 'I', 'Derivatives Proxy', 'Long Build-Up Proxy', ['bullish'], 1.1, (c) => {
  const priceUp = c.last.close > c.prevBar.close;
  const volUp = c.volZ > 0.5;
  const aboveEma = c.ema20Last && c.last.close > c.ema20Last;
  if (priceUp && volUp && aboveEma)
    return result(true, 58, 68, ['Price up', 'Volume rising', 'Above EMA20'],
      'Long build-up proxy: price rising with increasing volume above trend. Fresh long positions likely being established.', 'bullish');
  return notDetected();
});

rule('I4', 'I', 'Derivatives Proxy', 'Short Build-Up Proxy', ['bearish'], 1.1, (c) => {
  const priceDown = c.last.close < c.prevBar.close;
  const volUp = c.volZ > 0.5;
  const belowEma = c.ema20Last && c.last.close < c.ema20Last;
  if (priceDown && volUp && belowEma)
    return result(true, 58, 32, ['Price down', 'Volume rising', 'Below EMA20'],
      'Short build-up proxy: price declining with increasing volume below trend. Fresh short positions likely.', 'bearish');
  return notDetected();
});

rule('I5', 'I', 'Derivatives Proxy', 'Bullish Price Action (PCR Proxy)', ['bullish'], 0.8, (c) => {
  const strongClose = c.last.close > (c.dayHigh + c.dayLow) / 2 + (c.dayHigh - c.dayLow) * 0.3;
  const rsiHigh = c.rsiLast > 60;
  if (strongClose && rsiHigh)
    return result(true, 50, 65, ['Strong close', 'RSI bullish'],
      'Bullish PCR proxy: strong close in upper range with bullish RSI suggests favorable put-call balance.', 'bullish');
  return notDetected();
});

rule('I6', 'I', 'Derivatives Proxy', 'Bearish Price Action (PCR Proxy)', ['bearish'], 0.8, (c) => {
  const weakClose = c.last.close < (c.dayHigh + c.dayLow) / 2 - (c.dayHigh - c.dayLow) * 0.3;
  const rsiLow = c.rsiLast < 40;
  if (weakClose && rsiLow)
    return result(true, 50, 35, ['Weak close', 'RSI bearish'],
      'Bearish PCR proxy: weak close in lower range with bearish RSI suggests elevated put writing.', 'bearish');
  return notDetected();
});

rule('I7', 'I', 'Derivatives Proxy', 'Max Pain Zone (Swing Cluster)', ['neutral'], 0.7, (c) => {
  if (!c.sr.support?.length || !c.sr.resistance?.length) return notDetected();
  const allLevels = [...c.sr.support.map(s => s.price), ...c.sr.resistance.map(r => r.price)];
  const maxPainZone = mean(allLevels);
  const nearZone = Math.abs(c.last.close - maxPainZone) / maxPainZone < 0.01;
  if (nearZone)
    return result(true, 55, 50, [`Max pain zone: ${maxPainZone.toFixed(2)}`],
      `Price near swing cluster center at ${maxPainZone.toFixed(2)} -- this acts as a gravitational "max pain" zone for options.`, 'neutral');
  return notDetected();
});

rule('I8', 'I', 'Derivatives Proxy', 'OI Wall Proxy (Support/Resistance)', ['neutral'], 0.9, (c) => {
  const nearestS = c.sr.support?.[c.sr.support.length - 1];
  const nearestR = c.sr.resistance?.[0];
  if (!nearestS || !nearestR) return notDetected();
  const nearS = Math.abs(c.last.close - nearestS.price) / nearestS.price < 0.005;
  const nearR = Math.abs(c.last.close - nearestR.price) / nearestR.price < 0.005;
  if (nearS)
    return result(true, 60, 60, [`Near support wall: ${nearestS.price.toFixed(2)}`],
      `OI wall proxy: price near major support level ${nearestS.price.toFixed(2)}. Likely heavy put OI acts as support.`, 'bullish');
  if (nearR)
    return result(true, 60, 40, [`Near resistance wall: ${nearestR.price.toFixed(2)}`],
      `OI wall proxy: price near major resistance level ${nearestR.price.toFixed(2)}. Likely heavy call OI acts as resistance.`, 'bearish');
  return notDetected();
});

// ═══════════════════════════════════════════════════════════════════════════════
// GROUP J: Order Flow Proxies (8)
// ═══════════════════════════════════════════════════════════════════════════════
rule('J1', 'J', 'Order Flow Proxies', 'Aggressive Entry Proxy', ['bullish'], 1.2, (c) => {
  const bigGreen = c.last.close > c.last.open && (c.last.close - c.last.open) / c.last.open > 0.01;
  const highVol = c.volZ > 1.5;
  if (bigGreen && highVol)
    return result(true, 68, 72, ['Large green candle', `Vol Z: ${c.volZ.toFixed(1)}`],
      `Aggressive entry proxy: large bullish candle with ${(c.volZ).toFixed(1)}x volume. Strong directional buying.`, 'bullish');
  return notDetected();
});

rule('J2', 'J', 'Order Flow Proxies', 'Aggressive Exit Proxy', ['bearish'], 1.2, (c) => {
  const bigRed = c.last.close < c.last.open && (c.last.open - c.last.close) / c.last.open > 0.01;
  const highVol = c.volZ > 1.5;
  if (bigRed && highVol)
    return result(true, 68, 28, ['Large red candle', `Vol Z: ${c.volZ.toFixed(1)}`],
      `Aggressive exit proxy: large bearish candle with ${(c.volZ).toFixed(1)}x volume. Strong directional selling.`, 'bearish');
  return notDetected();
});

rule('J3', 'J', 'Order Flow Proxies', 'Absorption Proxy', ['bullish'], 1.1, (c) => {
  const range = c.last.high - c.last.low;
  const body = Math.abs(c.last.close - c.last.open);
  const heldLevel = c.sr.support?.some(s => Math.abs(c.last.low - s.price) / s.price < 0.003);
  if (range > 0 && body / range < 0.3 && c.volZ > 1.0 && heldLevel)
    return result(true, 65, 65, ['Small body on wide range', 'High volume', 'Held support'],
      'Absorption proxy: wide range with small body at support on high volume. Selling is being absorbed by passive buyers.', 'bullish');
  return notDetected();
});

rule('J4', 'J', 'Order Flow Proxies', 'Iceberg Order Proxy', ['neutral'], 1.0, (c) => {
  if (c.intra.length < 20) return notDetected();
  const levelVols = {};
  c.intra.forEach(bar => {
    const lvl = Math.round(bar.close);
    levelVols[lvl] = (levelVols[lvl] || 0) + bar.volume;
  });
  const maxVol = Math.max(...Object.values(levelVols));
  const avgVol = mean(Object.values(levelVols));
  if (maxVol > avgVol * 4)
    return result(true, 60, 50, ['Repeated volume at price level'],
      'Iceberg proxy: unusually high repeated volume at a specific price level. Large hidden order likely executing.', 'neutral');
  return notDetected();
});

rule('J5', 'J', 'Order Flow Proxies', 'Stop Hunt Pattern', ['neutral'], 1.0, (c) => {
  const roundBelow = Math.floor(c.last.close / 100) * 100;
  const roundAbove = Math.ceil(c.last.close / 100) * 100;
  const huntedBelow = c.last.low < roundBelow && c.last.close > roundBelow;
  const huntedAbove = c.last.high > roundAbove && c.last.close < roundAbove;
  if (huntedBelow)
    return result(true, 62, 65, [`Hunted stops below ${roundBelow}`, 'Recovered'],
      `Stop hunt: price swept below ${roundBelow} triggering stop losses then recovered. Buyers absorbed the selling.`, 'bullish');
  if (huntedAbove)
    return result(true, 62, 35, [`Hunted stops above ${roundAbove}`, 'Rejected'],
      `Stop hunt: price swept above ${roundAbove} triggering buy stops then reversed. Sellers absorbed the buying.`, 'bearish');
  return notDetected();
});

rule('J6', 'J', 'Order Flow Proxies', 'Liquidity Vacuum', ['neutral'], 1.1, (c) => {
  if (c.intra.length < 10) return notDetected();
  const lastBars = c.intra.slice(-3);
  const bigMove = Math.abs((lastBars.at(-1).close - lastBars[0].open) / lastBars[0].open) * 100;
  const lowVol = lastBars.every(b => b.volume < mean(c.intra.map(x => x.volume)) * 0.5);
  if (bigMove > 0.5 && lowVol)
    return result(true, 60, 50, [`Fast ${bigMove.toFixed(2)}% move`, 'Low volume (vacuum)'],
      `Liquidity vacuum: rapid ${bigMove.toFixed(2)}% move on thin volume. Price moved through a liquidity gap -- may retrace.`, 'neutral');
  return notDetected();
});

rule('J7', 'J', 'Order Flow Proxies', 'FOMO Buying Proxy', ['bullish'], 0.9, (c) => {
  if (c.intra.length < 15) return notDetected();
  const lateBars = c.intra.slice(Math.floor(c.intra.length * 0.7));
  const lateMove = ((lateBars.at(-1).close - lateBars[0].open) / lateBars[0].open) * 100;
  const lateVol = mean(lateBars.map(b => b.volume));
  const earlyVol = mean(c.intra.slice(0, Math.floor(c.intra.length * 0.3)).map(b => b.volume));
  if (lateMove > 0.5 && lateVol > earlyVol * 1.5)
    return result(true, 55, 60, ['Late surge', 'Volume expanding into close'],
      'FOMO buying proxy: late-session surge with expanding volume. Caution -- FOMO-driven moves often retrace.', 'bullish');
  return notDetected();
});

rule('J8', 'J', 'Order Flow Proxies', 'Panic Selling Proxy', ['bearish'], 1.0, (c) => {
  const bigDrop = ((c.last.close - c.prevClose) / c.prevClose) * 100;
  if (bigDrop < -2.5 && c.volZ > 2.0)
    return result(true, 65, 30, [`Drop: ${bigDrop.toFixed(2)}%`, `Extreme vol Z: ${c.volZ.toFixed(1)}`],
      `Panic selling proxy: ${bigDrop.toFixed(2)}% drop on ${c.volZ.toFixed(1)}x volume. Often marks a capitulation bottom -- watch for reversal.`, 'bearish');
  return notDetected();
});

// ═══════════════════════════════════════════════════════════════════════════════
// GROUP K: Time-Based Patterns (10)
// ═══════════════════════════════════════════════════════════════════════════════
rule('K1', 'K', 'Time-Based', 'Opening Drive (First 15 Min)', ['neutral'], 1.0, (c) => {
  if (c.intra.length < 3 || c.istMin < 20) return notDetected();
  const first3 = c.intra.slice(0, 3);
  const drive = ((first3.at(-1).close - first3[0].open) / first3[0].open) * 100;
  if (Math.abs(drive) > 0.5)
    return result(true, 60, drive > 0 ? 62 : 38, [`Opening drive: ${drive > 0 ? '+' : ''}${drive.toFixed(2)}%`],
      `Opening drive: strong ${Math.abs(drive).toFixed(2)}% move in first 15 minutes. ${drive > 0 ? 'Bullish' : 'Bearish'} tone set for the day.`, drive > 0 ? 'bullish' : 'bearish');
  return notDetected();
});

rule('K2', 'K', 'Time-Based', 'Midday Reversal (11:30-12:30)', ['neutral'], 0.9, (c) => {
  if (c.istMin < 330 || c.istMin > 450 || !c.intra.length) return notDetected();
  const midStart = Math.floor(c.intra.length * 0.4);
  const midEnd = Math.floor(c.intra.length * 0.6);
  const before = c.intra[midStart]?.close;
  const after = c.intra[midEnd]?.close;
  const earlyMove = c.intra[midStart]?.close && c.intra[0]?.open ? ((before - c.intra[0].open) / c.intra[0].open) * 100 : 0;
  const lateMove = after && before ? ((after - before) / before) * 100 : 0;
  if (Math.sign(earlyMove) !== Math.sign(lateMove) && Math.abs(lateMove) > 0.2)
    return result(true, 55, 50, ['Direction change in midday window'],
      `Midday reversal: morning was ${earlyMove > 0 ? 'up' : 'down'}, reversed in the 11:30-12:30 window.`, lateMove > 0 ? 'bullish' : 'bearish');
  return notDetected();
});

rule('K3', 'K', 'Time-Based', 'Lunch Lull (12:00-13:00)', ['neutral'], 0.6, (c) => {
  if (c.istMin < 360 || c.istMin > 420) return notDetected();
  return result(true, 50, 50, ['Lunch hours'],
    'Lunch lull: trading during low-volume lunch hours (12-1 PM). Reduced liquidity, avoid breakout trades.', 'neutral');
});

rule('K4', 'K', 'Time-Based', '2 PM Expansion', ['neutral'], 1.0, (c) => {
  if (c.istMin < 300 || !c.intra.length) return notDetected();
  const bars2pm = c.intra.filter((_, i) => {
    const t = c.intra[i].time;
    const d = new Date(t * 1000);
    const m = d.getUTCHours() * 60 + d.getUTCMinutes();
    return m >= 300;
  });
  if (bars2pm.length < 2) return notDetected();
  const rangeBefore = Math.max(...c.intra.slice(0, -bars2pm.length).map(b => b.high)) - Math.min(...c.intra.slice(0, -bars2pm.length).map(b => b.low));
  const rangeAfter = Math.max(...bars2pm.map(b => b.high)) - Math.min(...bars2pm.map(b => b.low));
  if (rangeAfter > rangeBefore * 0.4)
    return result(true, 55, bars2pm.at(-1).close > bars2pm[0].open ? 62 : 38, ['Range expansion after 2 PM'],
      '2 PM expansion: volatility increasing in the afternoon session. Directional move underway.', bars2pm.at(-1).close > bars2pm[0].open ? 'bullish' : 'bearish');
  return notDetected();
});

rule('K5', 'K', 'Time-Based', 'Power Hour (14:30-15:15)', ['neutral'], 1.1, (c) => {
  if (c.istMin < 330) return notDetected();
  return result(true, 45, 50, ['Power hour active'],
    'Power hour: high-volume institutional activity window. Moves in this period tend to have conviction.', 'neutral');
});

rule('K6', 'K', 'Time-Based', 'Closing Breakout', ['neutral'], 1.0, (c) => {
  if (c.istMin < 345 || !c.intra.length) return notDetected();
  const lateBars = c.intra.slice(-4);
  const lateMove = ((lateBars.at(-1).close - lateBars[0].open) / lateBars[0].open) * 100;
  if (Math.abs(lateMove) > 0.3)
    return result(true, 60, lateMove > 0 ? 65 : 35, [`Closing move: ${lateMove > 0 ? '+' : ''}${lateMove.toFixed(2)}%`],
      `Closing breakout: ${Math.abs(lateMove).toFixed(2)}% move in last 20 minutes. Institutional end-of-day positioning.`, lateMove > 0 ? 'bullish' : 'bearish');
  return notDetected();
});

rule('K7', 'K', 'Time-Based', 'Expiry Day Effect (Thursday)', ['neutral'], 0.8, (c) => {
  if (c.dayOfWeek !== 4) return notDetected();
  return result(true, 50, 50, ['Thursday = weekly expiry'],
    'Expiry day: Thursday weekly options expiry. Expect elevated volatility and potential mean-reversion toward max pain levels.', 'neutral');
});

rule('K8', 'K', 'Time-Based', 'Monday Gap Tendency', ['neutral'], 0.6, (c) => {
  if (c.dayOfWeek !== 1) return notDetected();
  const gapPct = ((c.open - c.prevClose) / c.prevClose) * 100;
  if (Math.abs(gapPct) > 0.3)
    return result(true, 50, 50, [`Monday gap: ${gapPct > 0 ? '+' : ''}${gapPct.toFixed(2)}%`],
      `Monday gap: market gapped ${gapPct > 0 ? 'up' : 'down'} on Monday open. Weekend news digestion -- gap fill probability elevated.`, 'neutral');
  return notDetected();
});

rule('K9', 'K', 'Time-Based', 'Friday Profit Booking', ['neutral'], 0.7, (c) => {
  if (c.dayOfWeek !== 5) return notDetected();
  if (c.istMin < 300) return notDetected();
  const stockPct = ((c.last.close - c.open) / c.open) * 100;
  if (stockPct > 0.5)
    return result(true, 50, 45, ['Friday afternoon', 'Stock up -- profit taking likely'],
      'Friday profit booking: stock had a good run and it\'s Friday afternoon. Profit-taking selling likely into close.', 'bearish');
  return notDetected();
});

rule('K10', 'K', 'Time-Based', 'Monthly Expiry Flow (Last Thursday)', ['neutral'], 0.8, (c) => {
  if (c.dayOfWeek !== 4) return notDetected();
  const now = new Date();
  const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  if (now.getDate() < lastDay - 6) return notDetected();
  return result(true, 55, 50, ['Monthly expiry Thursday'],
    'Monthly expiry: last Thursday of the month. Expect elevated volume and potential pinning toward strike prices.', 'neutral');
});

// ═══════════════════════════════════════════════════════════════════════════════
// GROUP L: AI Forecast Signals (8)
// ═══════════════════════════════════════════════════════════════════════════════
rule('L1', 'L', 'AI Forecasts', 'Tomorrow Bullish', ['bullish'], 0.9, (c) => {
  const score = (c.rsiLast > 55 ? 15 : 0) + (c.ema20Last && c.last.close > c.ema20Last ? 15 : 0) + (c.vwapLast && c.last.close > c.vwapLast ? 15 : 0) + (c.volZ > 0 ? 10 : 0);
  if (score >= 40)
    return result(true, score, 65 + score * 0.2, [`Score: ${score}/55`, 'Multiple bullish signals aligned'],
      `Tomorrow bullish forecast: ${score}/55 signal alignment score. Multiple indicators favor upside continuation.`, 'bullish');
  return notDetected();
});

rule('L2', 'L', 'AI Forecasts', 'Tomorrow Bearish', ['bearish'], 0.9, (c) => {
  const score = (c.rsiLast < 45 ? 15 : 0) + (c.ema20Last && c.last.close < c.ema20Last ? 15 : 0) + (c.vwapLast && c.last.close < c.vwapLast ? 15 : 0) + (c.volZ > 0 && c.last.close < c.last.open ? 10 : 0);
  if (score >= 40)
    return result(true, score, 35 - score * 0.2, [`Score: ${score}/55`, 'Multiple bearish signals'],
      `Tomorrow bearish forecast: ${score}/55 bearish signal alignment. Multiple indicators favor downside.`, 'bearish');
  return notDetected();
});

rule('L3', 'L', 'AI Forecasts', 'Tomorrow Sideways', ['neutral'], 0.7, (c) => {
  const lowAtr = c.atrPct < 1.0;
  const rangeDay = Math.abs((c.last.close - c.open) / c.open * 100) < 0.3;
  const lowVol = c.volZ < -0.3;
  if (lowAtr && rangeDay)
    return result(true, 55, 50, ['Low ATR%', 'Small move', lowVol ? 'Low volume' : ''].filter(Boolean),
      'Tomorrow sideways forecast: low volatility environment with minimal directional conviction. Range-bound trading expected.', 'neutral');
  return notDetected();
});

rule('L4', 'L', 'AI Forecasts', 'Weekly Bullish', ['bullish'], 1.0, (c) => {
  if (c.daily.length < 5) return notDetected();
  const weekMove = ((c.last.close - c.daily[c.daily.length - 5].open) / c.daily[c.daily.length - 5].open) * 100;
  const ema20Above50 = c.ema20Last > (c.ema50Last || 0);
  if (weekMove > 1 && ema20Above50)
    return result(true, 60, 68, [`Week move: +${weekMove.toFixed(2)}%`, 'EMA20 > EMA50'],
      `Weekly bullish: +${weekMove.toFixed(2)}% this week with positive trend structure. Momentum favors continuation.`, 'bullish');
  return notDetected();
});

rule('L5', 'L', 'AI Forecasts', 'Weekly Bearish', ['bearish'], 1.0, (c) => {
  if (c.daily.length < 5) return notDetected();
  const weekMove = ((c.last.close - c.daily[c.daily.length - 5].open) / c.daily[c.daily.length - 5].open) * 100;
  const ema20Below50 = c.ema20Last < (c.ema50Last || Infinity);
  if (weekMove < -1 && ema20Below50)
    return result(true, 60, 32, [`Week move: ${weekMove.toFixed(2)}%`, 'EMA20 < EMA50'],
      `Weekly bearish: ${weekMove.toFixed(2)}% this week with negative trend structure. Selling pressure dominates.`, 'bearish');
  return notDetected();
});

rule('L6', 'L', 'AI Forecasts', 'High Volatility Tomorrow', ['neutral'], 0.8, (c) => {
  if (c.atrPct < 1.8 && c.volZ < 1.5) return notDetected();
  return result(true, 55, 50, [`ATR%: ${c.atrPct.toFixed(2)}`, `Vol Z: ${c.volZ.toFixed(1)}`],
    `High volatility forecast: ATR at ${c.atrPct.toFixed(2)}% with elevated volume. Expect wide moves tomorrow -- use wider stops.`, 'neutral');
});

rule('L7', 'L', 'AI Forecasts', 'Low Volatility Tomorrow', ['neutral'], 0.7, (c) => {
  if (c.atrPct > 1.2 || c.volZ > 0) return notDetected();
  const insideDay = c.dayHigh && c.prevBar.high && c.dayHigh < c.prevBar.high;
  if (insideDay || c.atrPct < 0.7)
    return result(true, 55, 50, [`ATR%: ${c.atrPct.toFixed(2)}`, 'Low volatility regime'],
      'Low volatility forecast: compressed ATR suggests a quiet session tomorrow. Breakout setups may form.', 'neutral');
  return notDetected();
});

rule('L8', 'L', 'AI Forecasts', 'Regime Stability', ['neutral'], 0.6, (c) => {
  if (c.daily.length < 10) return notDetected();
  const moves = c.daily.slice(-10).map(d => ((d.close - d.open) / d.open) * 100);
  const consistency = moves.filter(m => Math.sign(m) === Math.sign(moves.at(-1))).length;
  if (consistency >= 7)
    return result(true, 55, moves.at(-1) > 0 ? 65 : 35, [`${consistency}/10 days same direction`],
      `Regime stability: ${consistency} of last 10 days moved in the same direction. Strong regime persistence.`, moves.at(-1) > 0 ? 'bullish' : 'bearish');
  return notDetected();
});

// ═══════════════════════════════════════════════════════════════════════════════
// GROUP M: Risk Alerts (10)
// ═══════════════════════════════════════════════════════════════════════════════
rule('M1', 'M', 'Risk Alerts', 'Avoid Long Today', ['risk'], 1.2, (c) => {
  const belowVwap = c.vwapLast && c.last.close < c.vwapLast;
  const belowEma = c.ema20Last && c.last.close < c.ema20Last;
  const bearishRsi = c.rsiLast < 40;
  if (belowVwap && belowEma && bearishRsi)
    return result(true, 70, 25, ['Below VWAP', 'Below EMA20', 'RSI weak'],
      'RISK ALERT: Multiple bearish signals aligned. Avoid initiating long positions until structure improves.', 'bearish');
  return notDetected();
});

rule('M2', 'M', 'Risk Alerts', 'Avoid Short Today', ['risk'], 1.2, (c) => {
  const aboveVwap = c.vwapLast && c.last.close > c.vwapLast;
  const aboveEma = c.ema20Last && c.last.close > c.ema20Last;
  const bullishRsi = c.rsiLast > 60;
  if (aboveVwap && aboveEma && bullishRsi)
    return result(true, 70, 75, ['Above VWAP', 'Above EMA20', 'RSI strong'],
      'RISK ALERT: Multiple bullish signals aligned. Avoid short selling until structure breaks down.', 'bullish');
  return notDetected();
});

rule('M3', 'M', 'Risk Alerts', 'High Risk Zone', ['risk'], 1.0, (c) => {
  if (c.atrPct < 2.0 && c.volZ < 2.0) return notDetected();
  return result(true, 65, 50, [`ATR%: ${c.atrPct.toFixed(2)}`, `Vol Z: ${c.volZ.toFixed(1)}`],
    `HIGH RISK: Volatility at ${c.atrPct.toFixed(2)}% ATR with ${c.volZ.toFixed(1)}x volume. Use reduced position size and wider stops.`, 'neutral');
});

rule('M4', 'M', 'Risk Alerts', 'Fake Breakout Risk', ['risk'], 1.1, (c) => {
  const nearResistance = c.sr.resistance?.[0] && Math.abs(c.last.close - c.sr.resistance[0].price) / c.sr.resistance[0].price < 0.005;
  const volDivergence = c.last.close > c.prevBar.close && c.last.volume < c.prevBar.volume;
  if (nearResistance && volDivergence)
    return result(true, 65, 35, ['Near resistance', 'Volume divergence'],
      'RISK: Fake breakout risk -- price near resistance with declining volume. Breakout may fail.', 'bearish');
  return notDetected();
});

rule('M5', 'M', 'Risk Alerts', 'Gap Fill Risk', ['risk'], 0.9, (c) => {
  const gapPct = c.prevClose ? ((c.open - c.prevClose) / c.prevClose) * 100 : 0;
  if (Math.abs(gapPct) < 0.5) return notDetected();
  return result(true, 55, 50, [`Gap: ${gapPct > 0 ? '+' : ''}${gapPct.toFixed(2)}%`],
    `RISK: ${gapPct > 0 ? 'Gap up' : 'Gap down'} of ${Math.abs(gapPct).toFixed(2)}%. Gap fills happen ~60% of the time -- consider gap-fill in risk management.`, 'neutral');
});

rule('M6', 'M', 'Risk Alerts', 'Volatility Squeeze Risk', ['risk'], 0.8, (c) => {
  if (c.daily.length < 5) return notDetected();
  const ranges = c.daily.slice(-5).map(d => (d.high - d.low) / d.close * 100);
  if (mean(ranges) > 1.5) return notDetected();
  return result(true, 55, 50, ['Multi-day range compression'],
    'RISK: Volatility squeeze detected. Multi-day range compression suggests imminent expansion -- position for breakout direction.', 'neutral');
});

rule('M7', 'M', 'Risk Alerts', 'Overbought Warning', ['risk'], 1.0, (c) => {
  if (!c.rsiLast || c.rsiLast < 72) return notDetected();
  return result(true, 65, 35, [`RSI: ${c.rsiLast.toFixed(1)}`],
    `RISK: RSI at ${c.rsiLast.toFixed(1)} (overbought). Mean-reversion risk elevated -- tighten stops on longs, avoid new entries.`, 'bearish');
});

rule('M8', 'M', 'Risk Alerts', 'Oversold Warning', ['risk'], 1.0, (c) => {
  if (!c.rsiLast || c.rsiLast > 28) return notDetected();
  return result(true, 65, 65, [`RSI: ${c.rsiLast.toFixed(1)}`],
    `RISK: RSI at ${c.rsiLast.toFixed(1)} (oversold). Bounce probability elevated -- consider reducing short exposure.`, 'bullish');
});

rule('M9', 'M', 'Risk Alerts', 'Trend Exhaustion', ['risk'], 1.0, (c) => {
  if (c.daily.length < 7) return notDetected();
  const last7 = c.daily.slice(-7);
  const greenDays = last7.filter(d => d.close > d.open).length;
  const redDays = last7.filter(d => d.close < d.open).length;
  const rsiExtreme = c.rsiLast > 75 || c.rsiLast < 25;
  if ((greenDays >= 6 || redDays >= 6) && rsiExtreme)
    return result(true, 65, 50, [`${greenDays >= 6 ? greenDays + ' green' : redDays + ' red'} days`, `RSI: ${c.rsiLast?.toFixed(1)}`],
      'RISK: Trend exhaustion -- extended directional run with extreme RSI. Reversal or consolidation likely.', greenDays >= 6 ? 'bearish' : 'bullish');
  return notDetected();
});

rule('M10', 'M', 'Risk Alerts', 'Regime Shift Warning', ['risk'], 1.2, (c) => {
  if (c.daily.length < 10) return notDetected();
  const first5 = c.daily.slice(-10, -5);
  const last5 = c.daily.slice(-5);
  const fBias = first5.filter(d => d.close > d.open).length;
  const lBias = last5.filter(d => d.close > d.open).length;
  if ((fBias >= 4 && lBias <= 1) || (fBias <= 1 && lBias >= 4))
    return result(true, 65, 50, ['Direction shift in recent 5 days vs prior 5 days'],
      'RISK: Regime shift detected -- market character changing from bullish to bearish (or vice versa). Reassess positions.', lBias > fBias ? 'bullish' : 'bearish');
  return notDetected();
});

// ═══════════════════════════════════════════════════════════════════════════════
// MAIN ENGINE
// ═══════════════════════════════════════════════════════════════════════════════
const GROUP_NAMES = {
  A: 'Volume-Price Patterns', B: 'Liquidity Traps', C: 'Intraday Reversals',
  D: 'Trend/Range', E: 'Market Context', F: 'Breadth Signals',
  G: 'Volume Anomalies', H: 'Swing Patterns', I: 'Derivatives Proxy',
  J: 'Order Flow Proxies', K: 'Time-Based', L: 'AI Forecasts', M: 'Risk Alerts',
};

function computeScores(detected) {
  let bullScore = 0, bearScore = 0;
  for (const d of detected) {
    const contribution = d.confidence * d.weight * (d.probability / 100);
    if (d.tags.includes('bullish')) bullScore += contribution;
    if (d.tags.includes('bearish')) bearScore += contribution;
  }
  const total = bullScore + bearScore || 1;
  return {
    bullScore: Math.round(clamp(bullScore / total * 100, 0, 100)),
    bearScore: Math.round(clamp(bearScore / total * 100, 0, 100)),
    verdict: bullScore > bearScore * 1.3 ? 'Strong Bullish' : bullScore > bearScore ? 'Bullish' : bearScore > bullScore * 1.3 ? 'Strong Bearish' : bearScore > bullScore ? 'Bearish' : 'Neutral',
  };
}

function computeRiskScore(ctx, detected) {
  let risk = 30; // baseline
  risk += clamp(ctx.atrPct * 12, 0, 25);
  risk += clamp(Math.abs(ctx.volZ) * 5, 0, 15);
  const riskRules = detected.filter(d => d.tags.includes('risk'));
  risk += riskRules.length * 5;
  if (ctx.rsiLast > 72 || ctx.rsiLast < 28) risk += 10;
  return Math.round(clamp(risk, 0, 100));
}

function clusterScenarios(detected) {
  const clusters = { Bullish: [], Bearish: [], Trap: [], Reversal: [], Momentum: [] };
  for (const d of detected) {
    if (d.tags.includes('bullish') && !d.tags.includes('trap')) clusters.Bullish.push(d);
    if (d.tags.includes('bearish') && !d.tags.includes('trap')) clusters.Bearish.push(d);
    if (d.tags.includes('trap')) clusters.Trap.push(d);
    if (d.group === 'C') clusters.Reversal.push(d);
    if (['D', 'G', 'H'].includes(d.group)) clusters.Momentum.push(d);
  }
  return Object.entries(clusters)
    .filter(([, items]) => items.length > 0)
    .map(([name, items]) => ({
      name,
      count: items.length,
      avgConfidence: Math.round(mean(items.map(i => i.confidence))),
      topSignal: items.sort((a, b) => b.confidence - a.confidence)[0],
    }));
}

export async function runScenarioEngine(symbol) {
  const cacheKey = `scenarios:${symbol.toUpperCase()}`;
  const hit = getCache(cacheKey);
  if (hit) return hit;

  const ctx = await buildContext(symbol);
  if (!ctx) return { error: 'Insufficient data', scenarios: [], bullScore: 50, bearScore: 50, riskScore: 50, verdict: 'Neutral', clusters: [], topSignals: [] };

  const detected = [];
  for (const rule of RULES) {
    try {
      const res = rule.evaluate(ctx);
      if (res?.detected) {
        detected.push({
          id: rule.id,
          group: rule.group,
          groupName: rule.groupName,
          name: rule.name,
          tags: rule.tags,
          weight: rule.weight,
          confidence: res.confidence,
          probability: res.probability,
          signals: res.signals,
          report: res.report,
          bias: res.bias,
        });
      }
    } catch { /* skip failed rules */ }
  }

  detected.sort((a, b) => b.confidence * b.weight - a.confidence * a.weight);
  const scores = computeScores(detected);
  const riskScore = computeRiskScore(ctx, detected);
  const clusters = clusterScenarios(detected);
  const topSignals = detected.slice(0, 10).map(d => ({
    id: d.id, name: d.name, group: d.group, groupName: d.groupName,
    confidence: d.confidence, probability: d.probability, bias: d.bias, report: d.report,
  }));

  const result = {
    symbol: symbol.toUpperCase(),
    scenarios: detected,
    totalRules: RULES.length,
    detectedCount: detected.length,
    ...scores,
    riskScore,
    clusters,
    topSignals,
    context: {
      price: ctx.price,
      prevClose: ctx.prevClose,
      changePct: ctx.prevClose ? +((ctx.price - ctx.prevClose) / ctx.prevClose * 100).toFixed(2) : 0,
      atrPct: +ctx.atrPct.toFixed(2),
      rsi: ctx.rsiLast ? +ctx.rsiLast.toFixed(1) : null,
      volZ: +ctx.volZ.toFixed(2),
      vwap: ctx.vwapLast ? +ctx.vwapLast.toFixed(2) : null,
    },
    updatedAt: new Date().toISOString(),
  };

  setCache(cacheKey, result, 60_000);
  return result;
}
