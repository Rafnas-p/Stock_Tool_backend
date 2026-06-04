import { getCache, setCache } from '../utils/memoryCache.js';
import { yahooChart } from './yahooService.js';

// ─── Sector Mapping ────────────────────────────────────────────────────────────
const SECTOR_MAP = {
  'Banking': ['HDFCBANK.NS', 'ICICIBANK.NS', 'SBIN.NS', 'KOTAKBANK.NS', 'AXISBANK.NS'],
  'IT': ['TCS.NS', 'INFY.NS', 'HCLTECH.NS', 'WIPRO.NS', 'TECHM.NS'],
  'Auto': ['MARUTI.NS', 'M&M.NS', 'BAJAJ-AUTO.NS'],
  'Metal': ['JSWSTEEL.NS', 'TATASTEEL.NS', 'HINDALCO.NS'],
  'Energy': ['ONGC.NS', 'NTPC.NS', 'POWERGRID.NS', 'COALINDIA.NS'],
  'FMCG': ['HINDUNILVR.NS', 'ITC.NS', 'NESTLEIND.NS'],
  'Pharma': ['SUNPHARMA.NS'],
  'Financial Services': ['BAJFINANCE.NS', 'LT.NS'],
  'Realty': ['ADANIENT.NS', 'ADANIPORTS.NS'],
  'Conglomerate': ['RELIANCE.NS'],
};

const ALL_STOCKS = [...new Set(Object.values(SECTOR_MAP).flat())];

const BANKNIFTY_STOCKS = SECTOR_MAP['Banking'];

const NIFTY_STOCKS = ALL_STOCKS;

// ─── Utility ───────────────────────────────────────────────────────────────────
function safeAvg(arr) {
  if (!arr.length) return 0;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }

async function fetchStockBatch(symbols, range = '1d', interval = '5m') {
  const results = await Promise.allSettled(
    symbols.map(async (sym) => {
      const { meta, candles } = await yahooChart(sym, range, interval);
      const last = candles.at(-1);
      const prev = candles.at(-2) || last;
      const price = last?.close ?? meta.regularMarketPrice ?? 0;
      const prevClose = meta.chartPreviousClose ?? prev?.close ?? price;
      const changePct = prevClose ? ((price - prevClose) / prevClose) * 100 : 0;
      const pointChange = price - prevClose;
      return {
        symbol: sym,
        name: meta.shortName || sym.replace('.NS', ''),
        price,
        prevClose,
        open: last?.open ?? null,
        high: last?.high ?? null,
        low: last?.low ?? null,
        volume: last?.volume ?? 0,
        changePct,
        pointChange,
        candles,
        meta,
      };
    })
  );
  return results
    .filter(r => r.status === 'fulfilled' && r.value.price > 0)
    .map(r => r.value);
}

async function fetchStockBatchDaily(symbols, range = '5d') {
  const results = await Promise.allSettled(
    symbols.map(async (sym) => {
      const { meta, candles } = await yahooChart(sym, range, '1d');
      const last = candles.at(-1);
      const prev = candles.at(-2) || last;
      const price = last?.close ?? meta.regularMarketPrice ?? 0;
      const prevClose = meta.chartPreviousClose ?? prev?.close ?? price;
      const changePct = prevClose ? ((price - prevClose) / prevClose) * 100 : 0;
      const allHighs = candles.map(c => c.high).filter(Boolean);
      const allLows = candles.map(c => c.low).filter(Boolean);
      const avgVolume = candles.length > 1
        ? candles.slice(0, -1).reduce((s, c) => s + (c.volume || 0), 0) / (candles.length - 1)
        : (last?.volume || 0);
      return {
        symbol: sym,
        name: meta.shortName || sym.replace('.NS', ''),
        price,
        prevClose,
        open: last?.open ?? null,
        high: last?.high ?? null,
        low: last?.low ?? null,
        volume: last?.volume ?? 0,
        avgVolume,
        changePct,
        pointChange: price - prevClose,
        fiveDayHigh: allHighs.length ? Math.max(...allHighs) : null,
        fiveDayLow: allLows.length ? Math.min(...allLows) : null,
        candles,
        meta,
      };
    })
  );
  return results
    .filter(r => r.status === 'fulfilled' && r.value.price > 0)
    .map(r => r.value);
}

// ─── Market Breadth ────────────────────────────────────────────────────────────
function computeBreadth(stocks) {
  const advances = stocks.filter(s => s.changePct > 0).length;
  const declines = stocks.filter(s => s.changePct < 0).length;
  const unchanged = stocks.filter(s => s.changePct === 0).length;
  const ratio = declines > 0 ? (advances / declines) : advances;

  // New highs / lows (5-day data)
  let newHighs = 0, newLows = 0;
  for (const s of stocks) {
    if (s.fiveDayHigh && s.price >= s.fiveDayHigh) newHighs++;
    if (s.fiveDayLow && s.price <= s.fiveDayLow) newLows++;
  }

  let interpretation;
  if (ratio >= 3) interpretation = 'Strong Bullish';
  else if (ratio >= 1.5) interpretation = 'Bullish';
  else if (ratio >= 0.67) interpretation = 'Neutral';
  else if (ratio >= 0.33) interpretation = 'Bearish';
  else interpretation = 'Strong Bearish';

  return { advances, declines, unchanged, ratio: +ratio.toFixed(2), newHighs, newLows, interpretation };
}

// ─── Sector Rotation ───────────────────────────────────────────────────────────
function computeSectors(stocks) {
  const stockMap = {};
  for (const s of stocks) stockMap[s.symbol] = s;

  const sectors = Object.entries(SECTOR_MAP).map(([name, syms]) => {
    const sectorStocks = syms.map(s => stockMap[s]).filter(Boolean);
    if (!sectorStocks.length) return null;
    const avgChange = safeAvg(sectorStocks.map(s => s.changePct));
    const totalVolume = sectorStocks.reduce((s, st) => s + (st.volume || 0), 0);
    const avgVolumeRatio = safeAvg(sectorStocks.map(s => s.avgVolume > 0 ? s.volume / s.avgVolume : 1));
    const momentum = avgChange * avgVolumeRatio;
    return {
      name,
      avgChange: +avgChange.toFixed(2),
      totalVolume,
      volumeStrength: +avgVolumeRatio.toFixed(2),
      momentumScore: +momentum.toFixed(2),
      stocks: sectorStocks.map(s => ({ symbol: s.symbol, name: s.name, changePct: +s.changePct.toFixed(2) })),
    };
  }).filter(Boolean);

  sectors.sort((a, b) => b.momentumScore - a.momentumScore);

  // Detect rotation: big momentum gap between top sectors
  const rotations = [];
  for (let i = 0; i < sectors.length - 1; i++) {
    const curr = sectors[i];
    const next = sectors[i + 1];
    if (curr.momentumScore > 0 && next.momentumScore < 0) {
      rotations.push({ from: next.name, to: curr.name, strength: Math.abs(curr.momentumScore - next.momentumScore) });
    }
  }

  return { sectors, rotations };
}

// ─── Index Contribution ────────────────────────────────────────────────────────
function computeIndexContribution(stocks, indexStocks) {
  const stockMap = {};
  for (const s of stocks) stockMap[s.symbol] = s;

  const relevant = indexStocks.map(s => stockMap[s]).filter(Boolean);
  if (!relevant.length) return { positive: [], negative: [] };

  // Weight proxy: price (higher priced stocks move index more)
  const totalWeight = relevant.reduce((s, st) => s + st.price, 0);
  const contributions = relevant.map(s => ({
    symbol: s.symbol,
    name: s.name,
    changePct: +s.changePct.toFixed(2),
    pointContribution: +((s.pointChange * (s.price / totalWeight))).toFixed(2),
  }));

  contributions.sort((a, b) => b.pointContribution - a.pointContribution);
  return {
    positive: contributions.filter(c => c.pointContribution > 0).slice(0, 5),
    negative: contributions.filter(c => c.pointContribution < 0).slice(-5).reverse(),
  };
}

// ─── BankNifty Reversal Detector ───────────────────────────────────────────────
function detectReversals(bankNiftyCandles, bankStocks) {
  if (!bankNiftyCandles || bankNiftyCandles.length < 10) return { detected: false };

  const candles = bankNiftyCandles;
  const first = candles[0];
  const last = candles.at(-1);
  const minLow = Math.min(...candles.map(c => c.low).filter(Boolean));
  const maxHigh = Math.max(...candles.map(c => c.high).filter(Boolean));
  const openPrice = first?.open ?? first?.close;
  const currentPrice = last?.close ?? last?.open;

  // Compute VWAP
  let pv = 0, vol = 0;
  const vwapSeries = candles.map(c => {
    const tp = (c.high + c.low + c.close) / 3;
    pv += tp * (c.volume || 1);
    vol += c.volume || 1;
    return vol > 0 ? pv / vol : tp;
  });
  const currentVwap = vwapSeries.at(-1);

  const patterns = [];

  // Morning Selloff Reversal: early drop > 0.5% then recovery > 0.8%
  const earlyCandles = candles.slice(0, Math.max(6, Math.floor(candles.length * 0.3)));
  const earlyLow = Math.min(...earlyCandles.map(c => c.low).filter(Boolean));
  const earlyDrop = ((earlyLow - openPrice) / openPrice) * 100;
  const recovery = ((currentPrice - earlyLow) / earlyLow) * 100;
  if (earlyDrop < -0.3 && recovery > 0.5) {
    patterns.push({ name: 'Morning Selloff Reversal', direction: 'Bullish', confidence: clamp(60 + recovery * 20, 60, 95) });
  }

  // Gap Down Recovery
  if (openPrice < (candles.length > 1 ? candles.at(-2)?.close ?? openPrice : openPrice) * 0.995 && currentPrice > openPrice) {
    const gapPct = ((openPrice - (candles.at(-2)?.close ?? openPrice)) / (candles.at(-2)?.close ?? openPrice)) * 100;
    patterns.push({ name: 'Gap Down Recovery', direction: 'Bullish', confidence: clamp(65 + Math.abs(gapPct) * 10, 65, 92) });
  }

  // Gap Up Failure
  if (openPrice > (candles.length > 1 ? candles.at(-2)?.close ?? openPrice : openPrice) * 1.005 && currentPrice < openPrice) {
    patterns.push({ name: 'Gap Up Failure', direction: 'Bearish', confidence: clamp(65 + Math.abs(earlyDrop) * 10, 65, 90) });
  }

  // VWAP Recovery
  const midIdx = Math.floor(candles.length / 2);
  if (candles[midIdx]?.close < vwapSeries[midIdx] && currentPrice > currentVwap) {
    patterns.push({ name: 'VWAP Recovery', direction: 'Bullish', confidence: 75 });
  }

  // Short Covering Rally: strong up move in last 30% of candles
  const lateCandles = candles.slice(Math.floor(candles.length * 0.7));
  if (lateCandles.length >= 3) {
    const lateStart = lateCandles[0]?.close;
    const lateEnd = lateCandles.at(-1)?.close;
    const lateMove = ((lateEnd - lateStart) / lateStart) * 100;
    if (lateMove > 0.4) {
      patterns.push({ name: 'Short Covering Rally', direction: 'Bullish', confidence: clamp(70 + lateMove * 15, 70, 93) });
    }
  }

  // Opening Range Breakout (first 3 candles range)
  const orCandles = candles.slice(0, 3);
  const orHigh = Math.max(...orCandles.map(c => c.high).filter(Boolean));
  const orLow = Math.min(...orCandles.map(c => c.low).filter(Boolean));
  if (currentPrice > orHigh) {
    patterns.push({ name: 'Opening Range Breakout', direction: 'Bullish', confidence: 80 });
  } else if (currentPrice < orLow) {
    patterns.push({ name: 'Opening Range Breakdown', direction: 'Bearish', confidence: 80 });
  }

  if (!patterns.length) return { detected: false };

  const best = patterns.sort((a, b) => b.confidence - a.confidence)[0];
  const leaders = bankStocks
    .filter(s => best.direction === 'Bullish' ? s.changePct > 0.5 : s.changePct < -0.5)
    .sort((a, b) => best.direction === 'Bullish' ? b.changePct - a.changePct : a.changePct - b.changePct)
    .slice(0, 3)
    .map(s => ({ symbol: s.symbol, name: s.name, changePct: +s.changePct.toFixed(2) }));

  return {
    detected: true,
    pattern: best.name,
    direction: best.direction,
    confidence: Math.round(best.confidence),
    patterns,
    leaders,
    timeline: candles.slice(0, 6).map((c, i) => ({
      time: `09:${15 + i * 15}`,
      price: c.close,
      changePct: +((((c.close - openPrice) / openPrice) * 100)).toFixed(2),
    })),
  };
}

// ─── Rush Detector ─────────────────────────────────────────────────────────────
function detectRush(stocks, niftyCandles) {
  if (!niftyCandles || niftyCandles.length < 6) return { detected: false };

  const recentCandles = niftyCandles.slice(-12);
  const avgVol = safeAvg(recentCandles.slice(0, -3).map(c => c.volume || 0));
  const latestCandle = recentCandles.at(-1);
  const latestVol = latestCandle?.volume || 0;
  const volSpike = avgVol > 0 ? (latestVol / avgVol) * 100 : 100;

  // Price acceleration: 3+ consecutive strong candles
  const last5 = niftyCandles.slice(-5);
  let accelCount = 0;
  let accelDirection = 0;
  for (let i = 1; i < last5.length; i++) {
    const move = ((last5[i].close - last5[i - 1].close) / last5[i - 1].close) * 100;
    if (Math.abs(move) > 0.1) {
      accelCount++;
      accelDirection += move > 0 ? 1 : -1;
    }
  }

  // Breadth expansion
  const advancing = stocks.filter(s => s.changePct > 0.3).length;
  const declining = stocks.filter(s => s.changePct < -0.3).length;
  const breadthExpansion = Math.max(advancing, declining) / Math.max(stocks.length, 1);

  const isRush = volSpike > 200 || accelCount >= 3 || breadthExpansion > 0.6;
  if (!isRush) return { detected: false };

  const isBullish = accelDirection > 0 || advancing > declining;
  const type = isBullish
    ? (breadthExpansion > 0.7 ? 'Institutional Buying' : 'Bullish Rush')
    : (breadthExpansion > 0.7 ? 'Institutional Selling' : 'Bearish Rush');

  const leaderStocks = stocks
    .filter(s => isBullish ? s.changePct > 1 : s.changePct < -1)
    .sort((a, b) => isBullish ? b.changePct - a.changePct : a.changePct - b.changePct)
    .slice(0, 5);

  const leader = leaderStocks[0];
  const followers = leaderStocks.slice(1).map(s => s.name);

  return {
    detected: true,
    type,
    direction: isBullish ? 'Bullish' : 'Bearish',
    volumeSpikePct: Math.round(volSpike - 100),
    confidence: clamp(Math.round(50 + (volSpike - 100) * 0.2 + accelCount * 8 + breadthExpansion * 30), 50, 95),
    leader: leader ? { symbol: leader.symbol, name: leader.name, changePct: +leader.changePct.toFixed(2) } : null,
    followers,
    breadthExpansion: +(breadthExpansion * 100).toFixed(1),
  };
}

// ─── Market Strength Score ─────────────────────────────────────────────────────
function computeStrength(niftyData, bankNiftyData, breadth, sectors, vixData) {
  let score = 50; // neutral base

  // NIFTY momentum (±15)
  score += clamp(niftyData.changePct * 8, -15, 15);
  // BANKNIFTY momentum (±10)
  score += clamp(bankNiftyData.changePct * 5, -10, 10);
  // Breadth (±15)
  if (breadth.ratio > 1) score += clamp((breadth.ratio - 1) * 8, 0, 15);
  else score -= clamp((1 - breadth.ratio) * 8, 0, 15);
  // Sector strength (±10)
  const topSectors = sectors.filter(s => s.avgChange > 0).length;
  score += (topSectors / Math.max(sectors.length, 1) - 0.5) * 20;
  // Volume (±5)
  const avgVolRatio = safeAvg(sectors.map(s => s.volumeStrength));
  score += clamp((avgVolRatio - 1) * 5, -5, 5);
  // VIX (±5) - lower VIX = more bullish
  if (vixData?.price) {
    if (vixData.price < 15) score += 5;
    else if (vixData.price < 20) score += 2;
    else if (vixData.price > 25) score -= 5;
    else if (vixData.price > 20) score -= 2;
  }

  score = clamp(Math.round(score), 0, 100);
  let label;
  if (score >= 80) label = 'Strong Bullish';
  else if (score >= 60) label = 'Bullish';
  else if (score >= 40) label = 'Neutral';
  else if (score >= 20) label = 'Bearish';
  else label = 'Strong Bearish';

  return { score, label };
}

// ─── Market Regime Detector ────────────────────────────────────────────────────
function detectRegime(niftyCandles, niftyData, breadth) {
  if (!niftyCandles || niftyCandles.length < 5) return { regime: 'Unknown', confidence: 0 };

  const first = niftyCandles[0];
  const last = niftyCandles.at(-1);
  const open = first?.open ?? first?.close;
  const prevClose = niftyData.prevClose || open;
  const current = last?.close ?? last?.open;
  const dayRange = Math.max(...niftyCandles.map(c => c.high).filter(Boolean)) - Math.min(...niftyCandles.map(c => c.low).filter(Boolean));
  const rangePct = (dayRange / prevClose) * 100;

  const gapPct = ((open - prevClose) / prevClose) * 100;
  const movePct = ((current - open) / open) * 100;
  const totalMove = ((current - prevClose) / prevClose) * 100;

  // Trend Day: strong directional move, wide range
  if (Math.abs(movePct) > 0.6 && rangePct > 0.8) {
    return { regime: 'Trend Day', confidence: clamp(Math.round(60 + Math.abs(movePct) * 20), 60, 95), direction: movePct > 0 ? 'Bullish' : 'Bearish' };
  }

  // Gap and Go: gap + continuation
  if (Math.abs(gapPct) > 0.3 && Math.sign(gapPct) === Math.sign(movePct)) {
    return { regime: 'Gap and Go', confidence: clamp(Math.round(65 + Math.abs(gapPct) * 15), 65, 90), direction: gapPct > 0 ? 'Bullish' : 'Bearish' };
  }

  // Gap Fill Day: gap then reversal
  if (Math.abs(gapPct) > 0.3 && Math.sign(gapPct) !== Math.sign(movePct) && Math.abs(totalMove) < 0.2) {
    return { regime: 'Gap Fill Day', confidence: clamp(Math.round(60 + Math.abs(gapPct) * 15), 60, 88) };
  }

  // Reversal Day: big early move then reversal
  const midIdx = Math.floor(niftyCandles.length / 2);
  const midPrice = niftyCandles[midIdx]?.close ?? current;
  const firstHalfMove = ((midPrice - open) / open) * 100;
  const secondHalfMove = ((current - midPrice) / midPrice) * 100;
  if (Math.sign(firstHalfMove) !== Math.sign(secondHalfMove) && Math.abs(secondHalfMove) > 0.3) {
    return { regime: 'Reversal Day', confidence: clamp(Math.round(60 + Math.abs(secondHalfMove) * 20), 60, 90), direction: secondHalfMove > 0 ? 'Bullish' : 'Bearish' };
  }

  // Range Day: narrow range, small move
  if (rangePct < 0.6 && Math.abs(totalMove) < 0.3) {
    return { regime: 'Range Day', confidence: clamp(Math.round(60 + (0.6 - rangePct) * 30), 60, 85) };
  }

  return { regime: 'Mixed / Transitioning', confidence: 45 };
}

// ─── Trade Opportunities ───────────────────────────────────────────────────────
function computeOpportunities(stocks) {
  const longs = stocks
    .filter(s => s.changePct > 0.8 && s.volume > s.avgVolume * 1.2)
    .sort((a, b) => b.changePct - a.changePct)
    .slice(0, 5)
    .map(s => ({
      symbol: s.symbol,
      name: s.name,
      type: 'Long',
      entry: +s.price.toFixed(2),
      stopLoss: +(s.low || s.price * 0.98).toFixed(2),
      target: +(s.price + (s.price - (s.low || s.price * 0.98)) * 2).toFixed(2),
      riskReward: '1:2',
      confidence: clamp(Math.round(60 + s.changePct * 5 + (s.volume / (s.avgVolume || 1)) * 5), 60, 92),
    }));

  const shorts = stocks
    .filter(s => s.changePct < -0.8 && s.volume > s.avgVolume * 1.2)
    .sort((a, b) => a.changePct - b.changePct)
    .slice(0, 5)
    .map(s => ({
      symbol: s.symbol,
      name: s.name,
      type: 'Short',
      entry: +s.price.toFixed(2),
      stopLoss: +(s.high || s.price * 1.02).toFixed(2),
      target: +(s.price - ((s.high || s.price * 1.02) - s.price) * 2).toFixed(2),
      riskReward: '1:2',
      confidence: clamp(Math.round(60 + Math.abs(s.changePct) * 5 + (s.volume / (s.avgVolume || 1)) * 5), 60, 92),
    }));

  const momentum = stocks
    .filter(s => Math.abs(s.changePct) > 1.5)
    .sort((a, b) => Math.abs(b.changePct) - Math.abs(a.changePct))
    .slice(0, 5)
    .map(s => ({
      symbol: s.symbol,
      name: s.name,
      type: s.changePct > 0 ? 'Bullish Momentum' : 'Bearish Momentum',
      entry: +s.price.toFixed(2),
      changePct: +s.changePct.toFixed(2),
      confidence: clamp(Math.round(55 + Math.abs(s.changePct) * 8), 55, 90),
    }));

  // Breakout: near 5-day high
  const breakouts = stocks
    .filter(s => s.fiveDayHigh && s.price >= s.fiveDayHigh * 0.995 && s.changePct > 0)
    .sort((a, b) => b.changePct - a.changePct)
    .slice(0, 5)
    .map(s => ({
      symbol: s.symbol,
      name: s.name,
      type: 'Breakout',
      entry: +s.price.toFixed(2),
      stopLoss: +(s.fiveDayHigh * 0.98).toFixed(2),
      target: +(s.price * 1.03).toFixed(2),
      confidence: clamp(Math.round(65 + s.changePct * 5), 65, 90),
    }));

  // Breakdown: near 5-day low
  const breakdowns = stocks
    .filter(s => s.fiveDayLow && s.price <= s.fiveDayLow * 1.005 && s.changePct < 0)
    .sort((a, b) => a.changePct - b.changePct)
    .slice(0, 5)
    .map(s => ({
      symbol: s.symbol,
      name: s.name,
      type: 'Breakdown',
      entry: +s.price.toFixed(2),
      stopLoss: +(s.fiveDayLow * 1.02).toFixed(2),
      target: +(s.price * 0.97).toFixed(2),
      confidence: clamp(Math.round(65 + Math.abs(s.changePct) * 5), 65, 90),
    }));

  return { longs, shorts, momentum, breakouts, breakdowns };
}

// ─── AI Insights ───────────────────────────────────────────────────────────────
function generateInsights(niftyData, bankNiftyData, breadth, sectorData, reversal, rush, strength, regime) {
  const insights = [];

  // Market overview
  if (strength.score >= 70) {
    insights.push({ text: 'Market is showing strong bullish momentum. Favor long setups.', bias: 'bullish' });
  } else if (strength.score <= 30) {
    insights.push({ text: 'Market is under bearish pressure. Caution on long positions.', bias: 'bearish' });
  } else {
    insights.push({ text: 'Market is in a neutral zone. Wait for clear directional signal.', bias: 'neutral' });
  }

  // BankNifty
  if (bankNiftyData.changePct > 0.5) {
    const leaders = sectorData.sectors?.find(s => s.name === 'Banking')?.stocks?.filter(s => s.changePct > 0.5) || [];
    const names = leaders.slice(0, 2).map(s => s.name).join(' and ') || 'banking stocks';
    insights.push({ text: `BankNifty strength is driven by ${names}.`, bias: 'bullish' });
  } else if (bankNiftyData.changePct < -0.5) {
    insights.push({ text: 'BankNifty is dragging the market with weakness in banking stocks.', bias: 'bearish' });
  }

  // Sector rotation
  if (sectorData.rotations?.length) {
    const r = sectorData.rotations[0];
    insights.push({ text: `Sector rotation detected from ${r.from} into ${r.to}.`, bias: 'neutral' });
  }

  // Breadth
  if (breadth.ratio >= 2) {
    insights.push({ text: `Strong market breadth with ${breadth.advances} advances vs ${breadth.declines} declines supports bullish continuation.`, bias: 'bullish' });
  } else if (breadth.ratio <= 0.5) {
    insights.push({ text: `Weak breadth (${breadth.advances} advances vs ${breadth.declines} declines) signals broad selling pressure.`, bias: 'bearish' });
  }

  // Reversal
  if (reversal.detected) {
    insights.push({ text: `${reversal.pattern} detected on BankNifty with ${reversal.confidence}% confidence.`, bias: reversal.direction === 'Bullish' ? 'bullish' : 'bearish' });
  }

  // Rush
  if (rush.detected) {
    insights.push({ text: `${rush.type} detected! ${rush.leader?.name || 'Market'} leading with ${rush.volumeSpikePct}% volume spike.`, bias: rush.direction === 'Bullish' ? 'bullish' : 'bearish' });
  }

  // Regime
  if (regime.regime !== 'Unknown' && regime.regime !== 'Mixed / Transitioning') {
    insights.push({ text: `Today is classified as a ${regime.regime} (${regime.confidence}% confidence).`, bias: 'neutral' });
  }

  // IT sector check
  const itSector = sectorData.sectors?.find(s => s.name === 'IT');
  if (itSector && itSector.avgChange < -0.5) {
    insights.push({ text: 'IT sector is under pressure and may drag NIFTY.', bias: 'bearish' });
  }

  return insights.slice(0, 6);
}

// ─── Main Entry Point ──────────────────────────────────────────────────────────
export async function getMarketIntelligence() {
  const key = 'intelligence:full';
  const hit = getCache(key);
  if (hit) return hit;

  // Fetch all stocks with daily data (5d for averages)
  const [intradayStocks, dailyStocks] = await Promise.all([
    fetchStockBatch(ALL_STOCKS, '1d', '5m'),
    fetchStockBatchDaily(ALL_STOCKS, '5d'),
  ]);

  // Merge daily stats into intraday stocks
  const dailyMap = {};
  for (const d of dailyStocks) dailyMap[d.symbol] = d;
  const mergedStocks = intradayStocks.map(s => ({
    ...s,
    avgVolume: dailyMap[s.symbol]?.avgVolume || s.volume,
    fiveDayHigh: dailyMap[s.symbol]?.fiveDayHigh || s.high,
    fiveDayLow: dailyMap[s.symbol]?.fiveDayLow || s.low,
  }));

  // Fetch index data
  const [niftyResult, bankNiftyResult, vixResult] = await Promise.allSettled([
    yahooChart('^NSEI', '1d', '5m'),
    yahooChart('^NSEBANK', '1d', '5m'),
    yahooChart('^CBOEIND', '1d', '5m'),
  ]);

  const niftyCandles = niftyResult.status === 'fulfilled' ? niftyResult.value.candles : [];
  const bankNiftyCandles = bankNiftyResult.status === 'fulfilled' ? bankNiftyResult.value.candles : [];
  const vixCandles = vixResult.status === 'fulfilled' ? vixResult.value.candles : [];

  const niftyMeta = niftyResult.status === 'fulfilled' ? niftyResult.value.meta : {};
  const bankNiftyMeta = bankNiftyResult.status === 'fulfilled' ? bankNiftyResult.value.meta : {};
  const vixMeta = vixResult.status === 'fulfilled' ? vixResult.value.meta : {};

  const niftyLast = niftyCandles.at(-1);
  const niftyData = {
    price: niftyLast?.close ?? niftyMeta.regularMarketPrice ?? 0,
    prevClose: niftyMeta.chartPreviousClose ?? niftyLast?.close ?? 0,
    changePct: niftyMeta.chartPreviousClose ? ((niftyLast?.close - niftyMeta.chartPreviousClose) / niftyMeta.chartPreviousClose) * 100 : 0,
  };

  const bankNiftyLast = bankNiftyCandles.at(-1);
  const bankNiftyData = {
    price: bankNiftyLast?.close ?? bankNiftyMeta.regularMarketPrice ?? 0,
    prevClose: bankNiftyMeta.chartPreviousClose ?? bankNiftyLast?.close ?? 0,
    changePct: bankNiftyMeta.chartPreviousClose ? ((bankNiftyLast?.close - bankNiftyMeta.chartPreviousClose) / bankNiftyMeta.chartPreviousClose) * 100 : 0,
  };

  const vixData = { price: vixCandles.at(-1)?.close ?? vixMeta.regularMarketPrice ?? null };

  // Compute all intelligence
  const breadth = computeBreadth(mergedStocks);
  const sectorData = computeSectors(mergedStocks);
  const niftyContribution = computeIndexContribution(mergedStocks, NIFTY_STOCKS);

  // BankNifty reversal needs bank stocks
  const bankStocks = mergedStocks.filter(s => BANKNIFTY_STOCKS.includes(s.symbol));
  const reversal = detectReversals(bankNiftyCandles, bankStocks);

  const rush = detectRush(mergedStocks, niftyCandles);
  const strength = computeStrength(niftyData, bankNiftyData, breadth, sectorData.sectors, vixData);
  const regime = detectRegime(niftyCandles, niftyData, breadth);
  const opportunities = computeOpportunities(mergedStocks);
  const insights = generateInsights(niftyData, bankNiftyData, breadth, sectorData, reversal, rush, strength, regime);

  const result = {
    strength,
    breadth,
    sectors: sectorData,
    niftyContribution,
    reversal,
    rush,
    regime,
    opportunities,
    insights,
    vix: vixData,
    updatedAt: new Date().toISOString(),
  };

  setCache(key, result, 60_000);
  return result;
}

// Lightweight exports for individual endpoints
export async function getSectorRotation() {
  const key = 'intelligence:sectors';
  const hit = getCache(key);
  if (hit) return hit;
  const stocks = await fetchStockBatchDaily(ALL_STOCKS, '5d');
  const merged = await fetchStockBatch(ALL_STOCKS, '1d', '5m');
  const dailyMap = {};
  for (const d of stocks) dailyMap[d.symbol] = d;
  const full = merged.map(s => ({ ...s, avgVolume: dailyMap[s.symbol]?.avgVolume || s.volume }));
  const result = computeSectors(full);
  setCache(key, result, 60_000);
  return result;
}

export async function getRushAlert() {
  const key = 'intelligence:rush';
  const hit = getCache(key);
  if (hit) return hit;
  const stocks = await fetchStockBatchDaily(ALL_STOCKS, '5d');
  const merged = await fetchStockBatch(ALL_STOCKS, '1d', '5m');
  const dailyMap = {};
  for (const d of stocks) dailyMap[d.symbol] = d;
  const full = merged.map(s => ({ ...s, avgVolume: dailyMap[s.symbol]?.avgVolume || s.volume }));
  const niftyResult = await yahooChart('^NSEI', '1d', '5m').catch(() => ({ candles: [] }));
  const result = detectRush(full, niftyResult.candles || []);
  setCache(key, result, 30_000);
  return result;
}

export async function getReversalAlert() {
  const key = 'intelligence:reversal';
  const hit = getCache(key);
  if (hit) return hit;
  const stocks = await fetchStockBatch(BANKNIFTY_STOCKS, '1d', '5m');
  const bn = await yahooChart('^NSEBANK', '1d', '5m').catch(() => ({ candles: [] }));
  const result = detectReversals(bn.candles || [], stocks);
  setCache(key, result, 60_000);
  return result;
}
