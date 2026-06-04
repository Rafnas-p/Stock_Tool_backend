import type { IntelligenceSnapshot, MarketClassification } from '../types/domain.js';

function bulletsForClassification(c: MarketClassification): string[] {
  switch (c) {
    case 'WAIT':
      return ['mixed signals', 'await cleaner structure', 'no asymmetric edge'];
    case 'BUY':
      return ['VWAP support', 'bullish EMA alignment', 'strong RSI', 'breakout confirmation'];
    case 'STRONG_BUY':
      return ['trend regime', 'volume confirmation', 'aligned momentum stack'];
    case 'NO_TRADE':
      return ['fake breakout risk', 'dangerous volatility', 'weak confirmation'];
    case 'SELL':
    case 'STRONG_SELL':
      return ['distribution cues', 'failed VWAP reclaim', 'momentum rollover'];
    case 'REVERSAL_ALERT':
      return ['extreme RSI into volatility pocket', 'two-sided liquidity'];
    default:
      return ['mixed signals', 'await clarity'];
  }
}

/** Narrative layer — deterministic from snapshot (replace with LLM + guardrails in prod). */
export function buildReasoning(snapshot: IntelligenceSnapshot): string[] {
  const base = bulletsForClassification(snapshot.classification);
  const extra: string[] = [];
  if (snapshot.regime.label === 'sideways') extra.push('range-bound microstructure');
  if (snapshot.relVolume != null && snapshot.relVolume < 0.7)
    extra.push('thin participation');
  if (snapshot.riskScore01 > 0.65) extra.push('risk-off gate active');
  if (snapshot.sentiment.score > 0.35) extra.push('positive news skew');
  if (snapshot.sentiment.score < -0.35) extra.push('negative news skew');
  return [...new Set([...extra, ...base])].slice(0, 8);
}
