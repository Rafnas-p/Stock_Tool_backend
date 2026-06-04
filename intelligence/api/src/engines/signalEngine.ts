import type { MarketClassification } from '../types/domain.js';
import type { IndicatorBundle } from './indicatorEngine.js';
import type { RegimeResult } from './marketRegimeEngine.js';
import type { RiskFlags } from './riskManagementEngine.js';

export interface SignalResult {
  classification: MarketClassification;
  directionalScore: number;
  confidence01: number;
  tradeQuality01: number;
}

function clamp01(x: number): number {
  return Math.max(0, Math.min(1, x));
}

/** Weighted institutional-style score with veto gates from risk engine. */
export function computeSignal(args: {
  indicators: IndicatorBundle;
  regime: RegimeResult;
  risk: RiskFlags;
  close: number;
  relVolume: number | null;
}): SignalResult {
  const { indicators: ind, regime, risk, close, relVolume } = args;
  let score = 0;

  if (ind.vwap != null && close >= ind.vwap) score += 12;
  else if (ind.vwap != null) score -= 10;

  if (ind.ema9 != null && ind.ema21 != null) {
    if (ind.ema9 > ind.ema21 && close > ind.ema9) score += 18;
    else if (ind.ema9 < ind.ema21 && close < ind.ema9) score -= 18;
  }

  if (ind.rsi14 != null) {
    if (ind.rsi14 > 52 && ind.rsi14 < 72) score += 10;
    if (ind.rsi14 < 48 && ind.rsi14 > 28) score -= 10;
    if (ind.rsi14 >= 72) score -= 6;
    if (ind.rsi14 <= 28) score += 6;
  }

  if (ind.macd.hist != null && ind.macd.signal != null && ind.macd.line != null) {
    if (ind.macd.hist > 0 && ind.macd.line > ind.macd.signal) score += 12;
    if (ind.macd.hist < 0 && ind.macd.line < ind.macd.signal) score -= 12;
  }

  if (ind.bb.upper != null && ind.bb.lower != null) {
    const bw = ind.bb.upper - ind.bb.lower;
    if (bw > 0) {
      const pctB = (close - ind.bb.lower) / bw;
      if (pctB > 0.95) score -= 8;
      if (pctB < 0.08) score += 8;
    }
  }

  if (relVolume != null) {
    if (relVolume > 1.35) score += Math.min(14, (relVolume - 1) * 10);
    if (relVolume < 0.55) score -= 15;
  }

  if (regime.label === 'trend' && ind.adx14 != null && ind.adx14 > 22) {
    score += score > 0 ? 8 : -8;
  }

  const directionalScore = Math.max(-100, Math.min(100, score));

  let classification: MarketClassification = 'WAIT';
  const absScore = Math.abs(directionalScore);

  if (risk.blockTrade) {
    classification = 'NO_TRADE';
  } else {
    if (directionalScore >= 62) classification = 'STRONG_BUY';
    else if (directionalScore >= 34) classification = 'BUY';
    else if (directionalScore <= -62) classification = 'STRONG_SELL';
    else if (directionalScore <= -34) classification = 'SELL';
    else classification = 'WAIT';
  }

  if (
    !risk.blockTrade &&
    ind.rsi14 != null &&
    (ind.rsi14 >= 76 || ind.rsi14 <= 24) &&
    regime.label === 'volatile'
  ) {
    classification = 'REVERSAL_ALERT';
  }

  const confirmation =
    (relVolume != null ? clamp01((relVolume - 0.5) / 1.2) : 0.35) *
    (regime.label === 'trend' ? 1 : regime.label === 'sideways' ? 0.55 : 0.75);

  const confidence01 = clamp01(
    absScore / 100 * 0.55 + confirmation * 0.35 + (risk.blockTrade ? 0 : 0.2)
  );

  const tradeQuality01 = clamp01(
    confirmation * (risk.blockTrade ? 0.2 : 1) * (absScore / 100)
  );

  return {
    classification,
    directionalScore,
    confidence01,
    tradeQuality01,
  };
}
