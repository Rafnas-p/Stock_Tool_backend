import type { OHLCV, BuyAnalysis, BuyReason } from '../types/domain.js';

const AI_URL = process.env.AI_ENGINE_URL || 'http://127.0.0.1:8100';

export async function detectBuyOpportunity(
  candles: OHLCV[],
  indicators: {
    rsi14: (number | null)[];
    macdLine: (number | null)[];
    vwap: (number | null)[];
  }
): Promise<BuyAnalysis> {
  const req = {
    closes: candles.map((c) => c.close),
    highs: candles.map((c) => c.high),
    lows: candles.map((c) => c.low),
    volumes: candles.map((c) => c.volume),
    rsi: indicators.rsi14,
    macd: indicators.macdLine,
    vwap: indicators.vwap,
  };

  try {
    const res = await fetch(`${AI_URL}/predict/buy`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req),
    });
    if (res.ok) {
      const data = await res.json();
      return data as BuyAnalysis;
    }
  } catch {
    console.warn('AI Engine unavailable for buy prediction, using fallback.');
  }

  return fallbackBuyDetection(candles, indicators);
}

function fallbackBuyDetection(
  candles: OHLCV[],
  indicators: {
    rsi14: (number | null)[];
    macdLine: (number | null)[];
    vwap: (number | null)[];
  }
): BuyAnalysis {
  let score = 0;
  const reasons: BuyReason[] = [];

  const lastRSI = indicators.rsi14[indicators.rsi14.length - 1];
  if (lastRSI !== null && lastRSI < 30) {
    score += 40;
    reasons.push({ code: 'RSI_OVERSOLD', message: `Local RSI oversold (${lastRSI.toFixed(1)}).` });
  }

  const lastClose = candles[candles.length - 1]?.close;
  const lastVWAP = indicators.vwap[indicators.vwap.length - 1];
  if (lastClose !== undefined && lastVWAP !== null && lastClose > lastVWAP) {
    score += 30;
    reasons.push({ code: 'ABOVE_VWAP', message: 'Local price is above VWAP.' });
  }

  const isPerfectTime = score >= 70;
  return { score, isPerfectTime, reasons };
}
