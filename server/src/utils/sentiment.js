const POS = /\b(surge|soar|rally|beat|growth|profit|upgrade|bull|record high|strong|expansion|deal|win|approval)\b/i;
const NEG = /\b(slump|crash|plunge|miss|loss|downgrade|bear|probe|lawsuit|fraud|ban|cut|warning|default|strike)\b/i;

export function headlineSentiment(headline) {
  const h = String(headline || '');
  const p = POS.test(h) ? 1 : 0;
  const n = NEG.test(h) ? 1 : 0;
  if (p && n) return { score: 0, label: 'mixed' };
  if (p) return { score: 0.65, label: 'positive' };
  if (n) return { score: -0.65, label: 'negative' };
  return { score: 0, label: 'neutral' };
}

export function enrichNewsWithSentiment(items) {
  if (!Array.isArray(items)) return [];
  const rows = items.map((n) => {
    const s = headlineSentiment(n.headline);
    return { ...n, sentiment: s.label, sentimentScore: s.score };
  });
  const avg =
    rows.length > 0 ? rows.reduce((a, x) => a + (x.sentimentScore || 0), 0) / rows.length : 0;
  return { items: rows, aggregate: { avgScore: avg, bias: avg > 0.15 ? 'positive' : avg < -0.15 ? 'negative' : 'neutral' } };
}
