import type { OHLCV } from '../types/domain.js';
import type { RegimeResult } from './marketRegimeEngine.js';

export interface RiskFlags {
  blockTrade: boolean;
  reasons: string[];
  riskScore01: number;
}

/** Capital protection: veto low-quality conditions before directional scoring. */
export function evaluateRisk(args: {
  candles: OHLCV[];
  regime: RegimeResult;
  relVolume: number | null;
  atrPct: number | null;
  spreadEstimatePct?: number | null;
}): RiskFlags {
  const reasons: string[] = [];
  let score = 0.15;

  if (args.regime.label === 'sideways') {
    reasons.push('sideways structure');
    score += 0.35;
  }
  if (args.relVolume != null && args.relVolume < 0.65) {
    reasons.push('weak volume');
    score += 0.25;
  }
  if (args.regime.label === 'volatile') {
    reasons.push('dangerous volatility');
    score += 0.35;
  }
  if (args.atrPct != null && args.atrPct > 3.2) {
    reasons.push('elevated ATR%');
    score += 0.2;
  }

  const last = args.candles[args.candles.length - 1];
  const prev = args.candles[args.candles.length - 2];
  if (prev && last) {
    const range = last.high - last.low;
    const prevRange = prev.high - prev.low;
    if (prevRange > 0 && range > prevRange * 2.8 && (args.relVolume ?? 1) < 1.1) {
      reasons.push('fake breakout risk');
      score += 0.25;
    }
  }

  const blockTrade =
    score >= 0.72 ||
    args.regime.label === 'volatile' ||
    (args.regime.label === 'sideways' && (args.relVolume ?? 0) < 0.75);

  return {
    blockTrade,
    reasons,
    riskScore01: Math.min(1, score),
  };
}

export function suggestStopAndTargets(
  side: 'long' | 'short',
  last: OHLCV,
  atr14: number | null,
  supports: number[],
  resistances: number[]
): { stop: number | null; targets: number[] } {
  const buf = atr14 != null ? atr14 * 1.25 : last.close * 0.006;
  if (side === 'long') {
    const stop = Math.min(last.low, ...(supports.length ? supports : [last.low])) - buf;
    const t1 = last.close + buf * 1.5;
    const t2 = resistances.length ? Math.min(...resistances) : last.close + buf * 2.5;
    return { stop, targets: [t1, t2].sort((a, b) => a - b) };
  }
  const stop = Math.max(last.high, ...(resistances.length ? resistances : [last.high])) + buf;
  const t1 = last.close - buf * 1.5;
  const t2 = supports.length ? Math.max(...supports) : last.close - buf * 2.5;
  return { stop, targets: [t1, t2].sort((a, b) => b - a) };
}
