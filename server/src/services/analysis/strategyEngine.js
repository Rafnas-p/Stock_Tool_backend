import { mean, stddev } from './features.js';

/**
 * Each strategy returns:
 * - name
 * - score: positive bullish, negative bearish
 * - confidence: 0..1
 * - tags: short labels
 * - note: human readable one-liner
 */

function clamp01(x) {
  return Math.max(0, Math.min(1, x));
}

function confFromMagnitude(score, max = 20) {
  return clamp01(Math.abs(score) / max);
}

export function runStrategies(ctx) {
  const out = [];
  out.push(vwapBounce(ctx));
  out.push(emaCrossover(ctx));
  out.push(rsiReversal(ctx));
  out.push(macdMomentum(ctx));
  out.push(breakout(ctx));
  out.push(pullbackContinuation(ctx));
  out.push(volumeBreakout(ctx));
  out.push(srRetest(ctx));
  out.push(trendContinuation(ctx));
  out.push(gapReaction(ctx));
  out.push(liquiditySweeps(ctx));
  out.push(institutionalActivity(ctx));
  out.push(marketStructureShift(ctx));
  out.push(bollingerBreakout(ctx));
  out.push(candlestickPatterns(ctx));
  out.push(rsiDivergence(ctx));
  out.push(antiGravityTrigger(ctx));
  out.push(volumePriceDivergence(ctx));
  out.push(deepBearishGravity(ctx));
  return out.filter(Boolean);
}

function liquiditySweeps({ candles, sr, atr }) {
  if (!candles?.length || !sr?.support?.length || !sr?.resistance?.length || !atr) return null;
  const last = candles[candles.length - 1];
  const prev = candles[candles.length - 2];
  const nearestS = sr.support[sr.support.length - 1]?.price;
  const nearestR = sr.resistance[0]?.price;

  let score = 0;
  let note = 'No liquidity sweep detected.';

  // Bullish Sweep: Price dipped below support but closed above it
  if (prev.low < nearestS && last.close > nearestS) {
    score = 16;
    note = 'Bullish liquidity sweep below support detected.';
  }
  // Bearish Sweep: Price poked above resistance but closed below it
  else if (prev.high > nearestR && last.close < nearestR) {
    score = -16;
    note = 'Bearish liquidity grab above resistance detected.';
  }

  if (score === 0) return null;
  return { name: 'Liquidity sweep', score, confidence: 0.8, tags: ['SMC', 'LIQUIDITY'], note };
}

function institutionalActivity({ volZ, last }) {
  if (volZ < 2.5) return null;
  const isGreen = last.close > last.open;
  const candleSize = Math.abs(last.close - last.open);
  const score = isGreen ? 18 : -18;
  const note = isGreen
    ? 'Heavy institutional buying detected (high volume + large body).'
    : 'Significant institutional selling detected (high volume + large body).';

  return { name: 'Institutional activity', score, confidence: 0.85, tags: ['SMC', 'VOLUME'], note };
}

function marketStructureShift({ candles }) {
  if (!candles || candles.length < 10) return null;
  const last = candles[candles.length - 1];
  const mid = candles[candles.length - 5];
  const start = candles[candles.length - 10];

  let score = 0;
  let note = 'Market structure is stable.';

  // Simple MSS: Break of previous swing
  if (last.close > mid.high && mid.high > start.high) {
    score = 12;
    note = 'Market structure shift: Higher Highs forming.';
  } else if (last.close < mid.low && mid.low < start.low) {
    score = -12;
    note = 'Market structure shift: Lower Lows forming.';
  }

  if (score === 0) return null;
  return { name: 'Market structure', score, confidence: 0.7, tags: ['TREND', 'STRUCTURE'], note };
}

function vwapBounce({ last, vwapLast, vwapSlope }) {
  if (vwapLast == null) return null;
  const dist = (last.close - vwapLast) / vwapLast;
  let score = 0;
  let note = 'VWAP neutral.';
  if (dist > 0.002 && vwapSlope >= 0) {
    score = 12;
    note = 'Price above rising VWAP (bullish bias).';
  } else if (dist < -0.002 && vwapSlope <= 0) {
    score = -12;
    note = 'Price below falling VWAP (bearish bias).';
  } else if (Math.abs(dist) <= 0.0015) {
    score = vwapSlope >= 0 ? 6 : -6;
    note = 'Price near VWAP (mean-reversion zone).';
  }
  return { name: 'VWAP bounce', score, confidence: confFromMagnitude(score), tags: ['VWAP'], note };
}

function emaCrossover({ ema20Last, ema50Last, ema20Prev, ema50Prev }) {
  if ([ema20Last, ema50Last, ema20Prev, ema50Prev].some((x) => x == null)) return null;
  const crossedUp = ema20Prev <= ema50Prev && ema20Last > ema50Last;
  const crossedDown = ema20Prev >= ema50Prev && ema20Last < ema50Last;
  let score = 0;
  let note = 'EMA crossover neutral.';
  if (crossedUp) {
    score = 15;
    note = 'EMA20 crossed above EMA50 (bullish momentum).';
  } else if (crossedDown) {
    score = -15;
    note = 'EMA20 crossed below EMA50 (bearish momentum).';
  } else {
    score = ema20Last > ema50Last ? 8 : -8;
    note = ema20Last > ema50Last ? 'EMA20 above EMA50 (trend supportive).' : 'EMA20 below EMA50 (trend weak).';
  }
  return { name: 'EMA crossover', score, confidence: confFromMagnitude(score, 18), tags: ['EMA'], note };
}

function rsiReversal({ rsiLast }) {
  if (rsiLast == null) return null;
  let score = 0;
  let note = 'RSI neutral.';
  if (rsiLast < 30) {
    score = 10;
    note = 'RSI oversold (reversal potential).';
  } else if (rsiLast > 70) {
    score = -10;
    note = 'RSI overbought (pullback risk).';
  } else if (rsiLast >= 55) {
    score = 5;
    note = 'RSI in bullish regime.';
  } else if (rsiLast <= 45) {
    score = -5;
    note = 'RSI in bearish regime.';
  }
  return { name: 'RSI reversal', score, confidence: confFromMagnitude(score, 12), tags: ['RSI'], note };
}

function macdMomentum({ macdLast, macdSignalLast, macdHistLast }) {
  if ([macdLast, macdSignalLast, macdHistLast].some((x) => x == null)) return null;
  const above = macdLast > macdSignalLast;
  const score = above ? 9 : -9;
  const note = above ? 'MACD above signal (momentum bullish).' : 'MACD below signal (momentum bearish).';
  const extra = Math.min(6, Math.abs(macdHistLast) * 3);
  return {
    name: 'MACD momentum',
    score: score + (above ? extra : -extra),
    confidence: confFromMagnitude(score + extra, 18),
    tags: ['MACD'],
    note,
  };
}

function breakout({ last, sr, atr }) {
  if (!sr?.resistance?.length || !sr?.support?.length || !atr) return null;
  const nearestR = sr.resistance[0]?.price;
  const nearestS = sr.support[sr.support.length - 1]?.price;
  let score = 0;
  let note = 'Breakout neutral.';
  if (nearestR && last.close > nearestR + 0.3 * atr) {
    score = 14;
    note = 'Breakout above resistance with range expansion.';
  } else if (nearestS && last.close < nearestS - 0.3 * atr) {
    score = -14;
    note = 'Breakdown below support with range expansion.';
  }
  return { name: 'Breakout', score, confidence: confFromMagnitude(score, 16), tags: ['S/R'], note };
}

function pullbackContinuation({ last, ema20Last, atr }) {
  if ([ema20Last, atr].some((x) => x == null)) return null;
  const dist = (last.close - ema20Last) / (atr || 1);
  let score = 0;
  let note = 'Pullback continuation neutral.';
  if (dist > 0.5) {
    score = 6;
    note = 'Above EMA20; pullbacks may be buyable.';
  } else if (dist < -0.5) {
    score = -6;
    note = 'Below EMA20; pullbacks may be sellable.';
  }
  return { name: 'Pullback continuation', score, confidence: confFromMagnitude(score, 10), tags: ['EMA'], note };
}

function volumeBreakout({ vol, volStats, last }) {
  if (!volStats) return null;
  const z = volStats.std > 0 ? (vol - volStats.mean) / volStats.std : 0;
  let score = 0;
  let note = 'Volume normal.';
  if (z >= 2.0) {
    score = 10;
    note = 'Volume spike detected (attention).';
    // Directional tilt: green candle vs red candle
    if (last.close < last.open) score = -10;
  }
  return { name: 'Volume breakout', score, confidence: clamp01(Math.abs(z) / 4), tags: ['VOLUME'], note };
}

function srRetest({ last, sr, atr }) {
  if (!sr?.support?.length || !sr?.resistance?.length || !atr) return null;
  const near = (price, level) => Math.abs(price - level) <= 0.25 * atr;
  const r = sr.resistance[0]?.price;
  const s = sr.support[sr.support.length - 1]?.price;
  let score = 0;
  let note = 'S/R retest neutral.';
  if (s && near(last.close, s) && last.close >= s) {
    score = 8;
    note = 'Near support (bounce probability).';
  } else if (r && near(last.close, r) && last.close <= r) {
    score = -8;
    note = 'Near resistance (rejection probability).';
  }
  return { name: 'Support/resistance retest', score, confidence: confFromMagnitude(score, 12), tags: ['S/R'], note };
}

function trendContinuation({ slopePctPerBar }) {
  if (slopePctPerBar == null) return null;
  let score = 0;
  let note = 'Trend neutral.';
  if (slopePctPerBar > 0.08) {
    score = 12;
    note = 'Trend slope strong upward.';
  } else if (slopePctPerBar < -0.08) {
    score = -12;
    note = 'Trend slope strong downward.';
  } else if (slopePctPerBar > 0.02) {
    score = 6;
    note = 'Trend slightly upward.';
  } else if (slopePctPerBar < -0.02) {
    score = -6;
    note = 'Trend slightly downward.';
  }
  return { name: 'Trend continuation', score, confidence: confFromMagnitude(score, 14), tags: ['TREND'], note };
}

function gapReaction({ intradayCandles }) {
  if (!intradayCandles?.length) return null;
  const dayOpen = intradayCandles[0].open;
  const last = intradayCandles[intradayCandles.length - 1];
  const gapPct = dayOpen ? ((dayOpen - last.close) / last.close) * 100 : 0;
  let score = 0;
  let note = 'Gap neutral.';
  if (gapPct > 0.8) {
    score = -6;
    note = 'Opened higher vs last; watch for gap-fill risk.';
  } else if (gapPct < -0.8) {
    score = 6;
    note = 'Opened lower vs last; watch for recovery bounce.';
  }
  return { name: 'Gap reaction', score, confidence: confFromMagnitude(score, 10), tags: ['GAP'], note };
}

function bollingerBreakout({ candles, atr }) {
  if (!candles || candles.length < 20) return null;
  const closes = candles.map(c => c.close);
  const mu = mean(closes.slice(-20));
  const sd = stddev(closes.slice(-20));
  const upper = mu + 2 * sd;
  const lower = mu - 2 * sd;
  const last = candles[candles.length - 1];

  let score = 0;
  let note = 'Inside Bollinger Bands.';
  if (last.close > upper) {
    score = 14;
    note = 'Bollinger Band breakout (bullish expansion).';
  } else if (last.close < lower) {
    score = -14;
    note = 'Bollinger Band breakdown (bearish expansion).';
  }
  if (score === 0) return null;
  return { name: 'Bollinger breakout', score, confidence: 0.75, tags: ['VOLATILITY', 'BB'], note };
}

function candlestickPatterns({ candles }) {
  if (!candles || candles.length < 5) return null;
  const last = candles[candles.length - 1];
  const prev = candles[candles.length - 2];
  const body = Math.abs(last.close - last.open);
  const range = last.high - last.low;
  const isGreen = last.close > last.open;
  const prevIsGreen = prev.close > prev.open;

  let score = 0;
  let note = '';

  // Bullish Engulfing
  if (!prevIsGreen && isGreen && last.close > prev.open && last.open < prev.close) {
    score = 12;
    note = 'Bullish Engulfing pattern detected.';
  }
  // Bearish Engulfing
  else if (prevIsGreen && !isGreen && last.close < prev.open && last.open > prev.close) {
    score = -12;
    note = 'Bearish Engulfing pattern detected.';
  }
  // Hammer
  else if (body / range < 0.3 && (last.high - Math.max(last.open, last.close)) / range < 0.1) {
    score = 10;
    note = 'Hammer/Pin-bar detected (bullish rejection).';
  }
  // Shooting Star
  else if (body / range < 0.3 && (Math.min(last.open, last.close) - last.low) / range < 0.1) {
    score = -10;
    note = 'Shooting Star detected (bearish rejection).';
  }

  if (score === 0) return null;
  return { name: 'Candle patterns', score, confidence: 0.8, tags: ['CANDLE'], note };
}

function rsiDivergence({ candles, ind }) {
  if (!candles || candles.length < 20 || !ind?.rsi) return null;
  const rsi = ind.rsi;
  const closes = candles.map((c) => c.close);

  const lookback = 15;
  const lastC = closes[closes.length - 1];
  const prevC = closes[closes.length - lookback];
  const lastR = rsi[rsi.length - 1];
  const prevR = rsi[rsi.length - lookback];

  if (lastR == null || prevR == null) return null;

  let score = 0;
  let note = '';

  // Bearish Divergence: Price higher highs, RSI lower highs
  if (lastC > prevC && lastR < prevR && lastR > 60) {
    score = -20;
    note = 'Bearish RSI Divergence: Bull trap risk detected.';
  }
  // Bullish Divergence: Price lower lows, RSI higher lows
  else if (lastC < prevC && lastR > prevR && lastR < 40) {
    score = 20;
    note = 'Bullish RSI Divergence: Potential accumulation/bottoming.';
  }

  if (score === 0) return null;
  return { name: 'RSI Divergence', score, confidence: 0.9, tags: ['QUANT', 'MOMENTUM'], note };
}

function antiGravityTrigger({ last, vwapLast, ema20Last, ema200Last, volZ, sr }) {
  if (vwapLast == null || ema20Last == null || ema200Last == null) return null;
  
  const isAboveVwap = last.close > vwapLast;
  const isAboveEma20 = last.close > ema20Last;
  const isAboveEma200 = last.close > ema200Last;
  const hasVolSupport = volZ > 1.2;
  const nearestS = sr?.support?.length ? sr.support[sr.support.length - 1].price : null;
  const isAboveSupport = nearestS ? last.close > nearestS : true;

  if (isAboveVwap && isAboveEma20 && isAboveEma200 && isAboveSupport) {
    const score = hasVolSupport ? 28 : 18;
    return {
      name: 'Anti-Gravity State',
      score,
      confidence: 0.98,
      tags: ['QUANT', 'GRAVITY'],
      note: `Strong Anti-Gravity State (Above VWAP & EMA 200) with positive momentum.`
    };
  }
  return null;
}

function deepBearishGravity({ last, vwapLast, ema200Last, volZ }) {
  if (vwapLast == null || ema200Last == null) return null;
  
  const isBelowVwap = last.close < vwapLast;
  const isBelowEma200 = last.close < ema200Last;

  if (isBelowVwap && isBelowEma200) {
    // If volume is huge (3x), maybe a recovery, else deep bearish
    if (volZ > 3.0) {
      return {
        name: 'Climax Recovery',
        score: 12,
        confidence: 0.6,
        tags: ['REVERSAL'],
        note: 'Deep bearish state but 3x volume suggests potential climax reversal.'
      };
    }
    return {
      name: 'Institutional Gravity',
      score: -28,
      confidence: 0.95,
      tags: ['QUANT', 'GRAVITY'],
      note: 'Price is trapped in Deep Institutional Gravity (Below VWAP & EMA 200).'
    };
  }
  return null;
}

function volumePriceDivergence({ candles, volZ }) {
  if (!candles || candles.length < 5) return null;
  const last = candles[candles.length - 1];
  const prev = candles[candles.length - 2];
  
  const priceUp = last.close > prev.close;
  const volDown = last.volume < prev.volume;
  
  const priceDown = last.close < prev.close;
  const volUp = last.volume > prev.volume && volZ > 1.5;

  if (priceUp && volDown) {
    return {
      name: 'Bull Trap Detection',
      score: -18,
      confidence: 0.85,
      tags: ['DIVERGENCE'],
      note: 'Fake Move Alert: Price rising on falling volume (Bull Trap).'
    };
  }

  if (priceDown && volUp) {
    return {
      name: 'Strong Selling Confirmation',
      score: -22,
      confidence: 0.9,
      tags: ['MOMENTUM'],
      note: 'Institutional Selling: Price dropping on rising volume.'
    };
  }

  return null;
}

export function aggregateStrategyScores(strategies) {
  const total = strategies.reduce((a, s) => a + s.score, 0);
  const abs = strategies.reduce((a, s) => a + Math.abs(s.score), 0) || 1;
  const confidence = Math.min(1, abs / 90);
  const avg = total / (strategies.length || 1);
  const dispersion = mean(strategies.map((s) => Math.abs(s.score - avg)));
  const agreement = Math.max(0, 1 - dispersion / 20);
  return { totalScore: total, confidence, agreement };
}

