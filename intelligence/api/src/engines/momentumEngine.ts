import type { OHLCV, MomentumAnalysis } from '../types/domain.js';

const AI_URL = process.env.AI_ENGINE_URL || 'http://127.0.0.1:8100';

export async function analyzeMomentum(candles: OHLCV[]): Promise<MomentumAnalysis> {
  const req = {
    closes: candles.map((c) => c.close),
    highs: candles.map((c) => c.high),
    lows: candles.map((c) => c.low),
    volumes: candles.map((c) => c.volume),
  };

  try {
    const res = await fetch(`${AI_URL}/predict/momentum`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req),
    });
    if (res.ok) {
      const data = await res.json();
      return {
        isGoodDay: data.is_good_day,
        score: data.score,
        verdict: data.verdict,
        explanation: data.explanation,
      };
    }
  } catch {
    console.warn('AI Engine unavailable for momentum prediction, using fallback.');
  }

  return fallbackMomentum(candles);
}

function fallbackMomentum(candles: OHLCV[]): MomentumAnalysis {
  if (candles.length < 14) {
    return {
      isGoodDay: false,
      score: 0,
      verdict: 'Insufficient Data',
      explanation: 'Not enough data to evaluate momentum.',
    };
  }

  const last14 = candles.slice(-14);
  const ranges = last14.map((c) => c.high - c.low);
  const avgRange = ranges.reduce((a, b) => a + b, 0) / ranges.length;
  const todayRange = candles[candles.length - 1].high - candles[candles.length - 1].low;
  const rangeRatio = todayRange / (avgRange + 1e-9);

  const vols = last14.map((c) => c.volume);
  const avgVol = vols.reduce((a, b) => a + b, 0) / vols.length;
  const relVol = candles[candles.length - 1].volume / (avgVol + 1e-9);

  let score = 0;
  if (rangeRatio > 1.3) score += 30;
  if (relVol > 1.4) score += 30;
  if (rangeRatio > 1.0) score += 10;
  if (relVol > 1.0) score += 10;

  score = Math.min(100, Math.max(0, score));
  const isGoodDay = score >= 55;

  return {
    isGoodDay,
    score,
    verdict: isGoodDay ? 'Good Moment — Trade Today' : 'Skip Today — Low Opportunity',
    explanation: isGoodDay
      ? 'Local analysis shows expanding volatility and volume.'
      : 'Market is quiet with limited opportunity. Preserve capital.',
  };
}
