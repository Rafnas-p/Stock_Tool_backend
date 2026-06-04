/** Pluggable sentiment: wire Redis/news API in production. */
const CACHE = new Map<string, { score: number; headline: string; ts: number }>();

export function getNewsSentiment(symbol: string): { score: number; headline: string } {
  const hit = CACHE.get(symbol.toUpperCase());
  if (hit && Date.now() - hit.ts < 120_000) return { score: hit.score, headline: hit.headline };
  return {
    score: 0,
    headline: 'No headline feed configured — neutral stance.',
  };
}

export function seedNewsSentiment(symbol: string, score: number, headline: string) {
  CACHE.set(symbol.toUpperCase(), { score, headline, ts: Date.now() });
}
