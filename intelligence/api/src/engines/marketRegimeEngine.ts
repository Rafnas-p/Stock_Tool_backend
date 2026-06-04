import type { OHLCV } from '../types/domain.js';

export interface RegimeResult {
  label: 'trend' | 'sideways' | 'volatile' | 'unknown';
  adxHint: number | null;
  atrPct: number | null;
}

/** ADX + ATR% classify chop vs trend vs dangerous volatility. */
export function detectRegime(
  adx14: number | null,
  atr14: number | null,
  lastClose: number
): RegimeResult {
  const atrPct =
    atr14 != null && lastClose > 0 ? (atr14 / lastClose) * 100 : null;

  if (adx14 == null || atrPct == null) {
    return { label: 'unknown', adxHint: adx14, atrPct };
  }

  if (atrPct > 3.5) return { label: 'volatile', adxHint: adx14, atrPct };
  if (adx14 < 18) return { label: 'sideways', adxHint: adx14, atrPct };
  return { label: 'trend', adxHint: adx14, atrPct };
}

export function rollingPivotZones(candles: OHLCV[], lookback = 5): {
  support: number[];
  resistance: number[];
} {
  if (candles.length < lookback * 3) return { support: [], resistance: [] };
  const lows: number[] = [];
  const highs: number[] = [];
  for (let i = lookback; i < candles.length - lookback; i++) {
    let isLow = true;
    let isHigh = true;
    for (let j = 1; j <= lookback; j++) {
      if (candles[i].low >= candles[i - j].low || candles[i].low >= candles[i + j].low)
        isLow = false;
      if (candles[i].high <= candles[i - j].high || candles[i].high <= candles[i + j].high)
        isHigh = false;
    }
    if (isLow) lows.push(candles[i].low);
    if (isHigh) highs.push(candles[i].high);
  }
  const last = candles[candles.length - 1].close;
  const support = lows.filter((l) => l < last).slice(-3);
  const resistance = highs.filter((h) => h > last).slice(-3);
  return { support, resistance };
}
