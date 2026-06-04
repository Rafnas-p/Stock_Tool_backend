import type { OHLCV } from '../types/domain.js';

export function emaSeries(values: Array<number | null>, period: number): Array<number | null> {
  const k = 2 / (period + 1);
  const out: Array<number | null> = new Array(values.length).fill(null);
  let emaPrev: number | null = null;
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (v == null || Number.isNaN(v)) {
      out[i] = null;
      continue;
    }
    if (emaPrev === null) {
      if (i >= period - 1) {
        let sum = 0;
        let ok = true;
        for (let j = 0; j < period; j++) {
          const x = values[i - period + 1 + j];
          if (x == null || Number.isNaN(x)) {
            ok = false;
            break;
          }
          sum += x;
        }
        if (ok) {
          emaPrev = sum / period;
          out[i] = emaPrev;
        }
      }
    } else {
      emaPrev = v * k + emaPrev * (1 - k);
      out[i] = emaPrev;
    }
  }
  return out;
}

export function rsiSeries(closes: number[], period = 14): Array<number | null> {
  const out: Array<number | null> = new Array(closes.length).fill(null);
  if (closes.length < period + 1) return out;

  let avgGain = 0;
  let avgLoss = 0;
  for (let i = 1; i <= period; i++) {
    const ch = closes[i] - closes[i - 1];
    if (ch >= 0) avgGain += ch;
    else avgLoss -= ch;
  }
  avgGain /= period;
  avgLoss /= period;

  const pushRsi = (idx: number) => {
    if (avgLoss === 0) out[idx] = 100;
    else {
      const rs = avgGain / avgLoss;
      out[idx] = 100 - 100 / (1 + rs);
    }
  };
  pushRsi(period);

  for (let i = period + 1; i < closes.length; i++) {
    const ch = closes[i] - closes[i - 1];
    const g = ch > 0 ? ch : 0;
    const l = ch < 0 ? -ch : 0;
    avgGain = (avgGain * (period - 1) + g) / period;
    avgLoss = (avgLoss * (period - 1) + l) / period;
    pushRsi(i);
  }
  return out;
}

export function vwapSeries(candles: OHLCV[]): Array<number | null> {
  let pv = 0;
  let vv = 0;
  const out: Array<number | null> = [];
  for (const c of candles) {
    const tp = (c.high + c.low + c.close) / 3;
    pv += tp * c.volume;
    vv += c.volume;
    out.push(vv > 0 ? pv / vv : null);
  }
  return out;
}

export function smaAt(values: number[], period: number, i: number): number | null {
  if (i < period - 1) return null;
  let sum = 0;
  for (let j = 0; j < period; j++) sum += values[i - j];
  return sum / period;
}

export function bollinger(
  closes: number[],
  period: number,
  mult: number
): { upper: Array<number | null>; middle: Array<number | null>; lower: Array<number | null> } {
  const upper: Array<number | null> = new Array(closes.length).fill(null);
  const middle: Array<number | null> = new Array(closes.length).fill(null);
  const lower: Array<number | null> = new Array(closes.length).fill(null);
  for (let i = period - 1; i < closes.length; i++) {
    let sum = 0;
    for (let j = 0; j < period; j++) sum += closes[i - j];
    const m = sum / period;
    middle[i] = m;
    let varSum = 0;
    for (let j = 0; j < period; j++) {
      const d = closes[i - j] - m;
      varSum += d * d;
    }
    const sd = Math.sqrt(varSum / period);
    upper[i] = m + mult * sd;
    lower[i] = m - mult * sd;
  }
  return { upper, middle, lower };
}

export function macdSeries(closes: number[]): {
  line: Array<number | null>;
  signal: Array<number | null>;
  hist: Array<number | null>;
} {
  const ema12 = emaSeries(closes, 12);
  const ema26 = emaSeries(closes, 26);
  const line: Array<number | null> = closes.map((_, i) => {
    const a = ema12[i];
    const b = ema26[i];
    if (a == null || b == null) return null;
    return a - b;
  });
  const signal = emaSeries(line, 9);
  const hist = closes.map((_, i) => {
    const l = line[i];
    const s = signal[i];
    if (l == null || s == null) return null;
    return l - s;
  });
  return { line, signal, hist };
}

function trueRange(h: number, l: number, prevClose: number): number {
  return Math.max(h - l, Math.abs(h - prevClose), Math.abs(l - prevClose));
}

/** Wilder ATR */
export function atrSeries(candles: OHLCV[], period = 14): Array<number | null> {
  const out: Array<number | null> = new Array(candles.length).fill(null);
  if (candles.length < period + 1) return out;
  const tr: number[] = [];
  for (let i = 1; i < candles.length; i++) {
    tr.push(trueRange(candles[i].high, candles[i].low, candles[i - 1].close));
  }
  let atr = 0;
  for (let i = 0; i < period; i++) atr += tr[i];
  atr /= period;
  out[period] = atr;
  for (let i = period; i < tr.length; i++) {
    atr = (atr * (period - 1) + tr[i]) / period;
    out[i + 1] = atr;
  }
  return out;
}

/** Simplified ADX (Wilder-style smoothing on DX). */
export function adxSeries(candles: OHLCV[], period = 14): Array<number | null> {
  const n = candles.length;
  const out: Array<number | null> = new Array(n).fill(null);
  if (n < period * 2) return out;

  const tr: number[] = [];
  const plusDM: number[] = [];
  const minusDM: number[] = [];
  for (let i = 1; i < n; i++) {
    const up = candles[i].high - candles[i - 1].high;
    const down = candles[i - 1].low - candles[i].low;
    let p = 0;
    let m = 0;
    if (up > down && up > 0) p = up;
    if (down > up && down > 0) m = down;
    plusDM.push(p);
    minusDM.push(m);
    tr.push(trueRange(candles[i].high, candles[i].low, candles[i - 1].close));
  }

  let smTr = 0;
  let smPlus = 0;
  let smMinus = 0;
  for (let i = 0; i < period; i++) {
    smTr += tr[i];
    smPlus += plusDM[i];
    smMinus += minusDM[i];
  }

  const dxVals: number[] = [];
  for (let i = period - 1; i < tr.length; i++) {
    if (i >= period) {
      smTr = smTr - smTr / period + tr[i];
      smPlus = smPlus - smPlus / period + plusDM[i];
      smMinus = smMinus - smMinus / period + minusDM[i];
    }
    const pdi = smTr > 0 ? (100 * smPlus) / smTr : 0;
    const mdi = smTr > 0 ? (100 * smMinus) / smTr : 0;
    const dx = pdi + mdi > 0 ? (100 * Math.abs(pdi - mdi)) / (pdi + mdi) : 0;
    dxVals.push(dx);
  }

  let adx = 0;
  for (let i = 0; i < period && i < dxVals.length; i++) adx += dxVals[i];
  adx /= Math.min(period, dxVals.length);

  const startIdx = period + period - 1;
  if (startIdx < n) out[startIdx] = adx;

  let k = period;
  for (let j = startIdx + 1; j < n; j++, k++) {
    const dx = dxVals[k - 1];
    if (dx == null) continue;
    adx = (adx * (period - 1) + dx) / period;
    out[j] = adx;
  }
  return out;
}

export interface IndicatorBundle {
  lastIdx: number;
  vwap: number | null;
  ema9: number | null;
  ema21: number | null;
  rsi14: number | null;
  macd: { line: number | null; signal: number | null; hist: number | null };
  adx14: number | null;
  atr14: number | null;
  bb: { upper: number | null; middle: number | null; lower: number | null };
}

export function computeIndicators(candles: OHLCV[]): IndicatorBundle {
  const closes = candles.map((c) => c.close);
  const lastIdx = candles.length - 1;
  const vw = vwapSeries(candles);
  const e9 = emaSeries(closes, 9);
  const e21 = emaSeries(closes, 21);
  const rsi = rsiSeries(closes, 14);
  const macd = macdSeries(closes);
  const adx = adxSeries(candles, 14);
  const atr = atrSeries(candles, 14);
  const bb = bollinger(closes, 20, 2);

  return {
    lastIdx,
    vwap: vw[lastIdx] ?? null,
    ema9: e9[lastIdx] ?? null,
    ema21: e21[lastIdx] ?? null,
    rsi14: rsi[lastIdx] ?? null,
    macd: {
      line: macd.line[lastIdx] ?? null,
      signal: macd.signal[lastIdx] ?? null,
      hist: macd.hist[lastIdx] ?? null,
    },
    adx14: adx[lastIdx] ?? null,
    atr14: atr[lastIdx] ?? null,
    bb: {
      upper: bb.upper[lastIdx] ?? null,
      middle: bb.middle[lastIdx] ?? null,
      lower: bb.lower[lastIdx] ?? null,
    },
  };
}
