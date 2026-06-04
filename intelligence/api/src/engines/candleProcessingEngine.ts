import type { OHLCV } from '../types/domain.js';

export interface CandleProcessResult {
  candles: OHLCV[];
  relVolume: number | null;
  avgVolume: number | null;
}

function validBar(c: OHLCV): boolean {
  return (
    Number.isFinite(c.open) &&
    Number.isFinite(c.high) &&
    Number.isFinite(c.low) &&
    Number.isFinite(c.close) &&
    Number.isFinite(c.volume) &&
    c.high >= Math.max(c.open, c.close, c.low) &&
    c.low <= Math.min(c.open, c.close, c.high)
  );
}

/** Normalize, sort, dedupe by time; compute relative volume vs trailing window. */
export function processCandles(raw: OHLCV[], volLookback = 20): CandleProcessResult {
  const byTime = new Map<number, OHLCV>();
  for (const c of raw) {
    if (!validBar(c)) continue;
    const prev = byTime.get(c.time);
    if (!prev || c.volume >= prev.volume) byTime.set(c.time, c);
  }
  const candles = [...byTime.values()].sort((a, b) => a.time - b.time);
  const n = candles.length;
  if (n < 2) return { candles, relVolume: null, avgVolume: null };

  let sum = 0;
  const start = Math.max(0, n - 1 - volLookback);
  for (let i = start; i < n - 1; i++) sum += candles[i].volume;
  const denom = n - 1 - start;
  const avgVolume = denom > 0 ? sum / denom : null;
  const last = candles[n - 1];
  const relVolume =
    avgVolume && avgVolume > 0 ? last.volume / avgVolume : null;

  return { candles, relVolume, avgVolume };
}
