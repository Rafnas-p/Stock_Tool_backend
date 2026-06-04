import type { IntelligenceSnapshot } from '../types/domain.js';

const lastSig = new Map<string, string>();

export function buildAlerts(symbol: string, snap: IntelligenceSnapshot): string[] {
  const alerts: string[] = [];
  const key = `${symbol}:${snap.classification}`;
  const prev = lastSig.get(symbol);
  if (prev && prev !== key && snap.classification !== 'WAIT') {
    alerts.push(`Regime shift → ${snap.classification}`);
  }
  lastSig.set(symbol, key);

  if (snap.classification === 'REVERSAL_ALERT') {
    alerts.push('Reversal risk — reduce size, widen invalidation.');
  }
  if (snap.riskScore01 > 0.78) {
    alerts.push('Risk throttle — elevated veto probability.');
  }
  return alerts;
}
