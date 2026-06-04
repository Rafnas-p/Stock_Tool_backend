import type { OHLCV, ShortSellAnalysis, ShortSellReason } from '../types/domain.js';

interface ShortSellPredictionRequest {
  closes: number[];
  highs: number[];
  lows: number[];
  volumes: number[];
  rsi: (number | null)[];
  macd: (number | null)[];
  vwap: (number | null)[];
}

const AI_URL = process.env.AI_ENGINE_URL || 'http://127.0.0.1:8100';

export async function detectShortSellOpportunity(
  candles: OHLCV[],
  indicators: {
    rsi14: (number | null)[];
    macdLine: (number | null)[];
    vwap: (number | null)[];
  }
): Promise<ShortSellAnalysis> {
  const req: ShortSellPredictionRequest = {
    closes: candles.map((c) => c.close),
    highs: candles.map((c) => c.high),
    lows: candles.map((c) => c.low),
    volumes: candles.map((c) => c.volume),
    rsi: indicators.rsi14,
    macd: indicators.macdLine,
    vwap: indicators.vwap,
  };

  try {
    const res = await fetch(`${AI_URL}/predict/short-sell`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req),
    });

    if (res.ok) {
      const data = await res.json();
      return data as ShortSellAnalysis;
    }
  } catch (err) {
    console.warn('AI Engine unavailable for short-sell prediction, using fallback.');
  }

  // Fallback if AI engine is unreachable
  return fallbackShortSellDetection(candles, indicators);
}

function fallbackShortSellDetection(
  candles: OHLCV[],
  indicators: {
    rsi14: (number | null)[];
    macdLine: (number | null)[];
    vwap: (number | null)[];
  }
): ShortSellAnalysis {
  let score = 0;
  const reasons: ShortSellReason[] = [];

  const lastRSI = indicators.rsi14[indicators.rsi14.length - 1];
  if (lastRSI !== null && lastRSI > 75) {
    score += 40;
    reasons.push({ code: 'RSI_OVERBOUGHT', message: `Local RSI overbought (${lastRSI.toFixed(1)}).` });
  }

  const lastClose = candles[candles.length - 1]?.close;
  const lastVWAP = indicators.vwap[indicators.vwap.length - 1];
  if (lastClose !== undefined && lastVWAP !== null && lastClose < lastVWAP) {
    score += 30;
    reasons.push({ code: 'BELOW_VWAP', message: 'Local price dropped below VWAP.' });
  }

  const isPerfectTime = score >= 70;
  return { score, isPerfectTime, reasons };
}
