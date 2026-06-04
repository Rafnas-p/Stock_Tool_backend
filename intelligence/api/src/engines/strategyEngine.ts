import type { IntelligenceSnapshot, MarketClassification } from '../types/domain.js';

export interface StrategyDirective {
  allowEntry: boolean;
  stance: 'flat' | 'long_bias' | 'short_bias';
  notes: string[];
}

/** Higher-level playbook — honors risk-first ordering from upstream snapshot. */
export function deriveStrategy(snapshot: IntelligenceSnapshot): StrategyDirective {
  const c: MarketClassification = snapshot.classification;
  const notes: string[] = [];

  if (snapshot.riskScore01 >= 0.72 || c === 'NO_TRADE') {
    notes.push('Capital preservation — stand down.');
    return { allowEntry: false, stance: 'flat', notes };
  }

  if (c === 'STRONG_BUY' || c === 'BUY') {
    notes.push('Quality overlay confirms alignment.');
    return { allowEntry: snapshot.tradeQuality01 > 0.45, stance: 'long_bias', notes };
  }
  if (c === 'STRONG_SELL' || c === 'SELL') {
    notes.push('Bearish playbook — fade strength / hedges.');
    return { allowEntry: snapshot.tradeQuality01 > 0.45, stance: 'short_bias', notes };
  }

  notes.push('Wait for regime + volume confirmation.');
  return { allowEntry: false, stance: 'flat', notes };
}
