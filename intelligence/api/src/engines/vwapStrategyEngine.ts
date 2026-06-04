import type { OHLCV, VwapStrategyStatus, VwapStrategyState } from '../types/domain.js';

export function analyzeVwapStrategy(
  symbol: string,
  candles: OHLCV[],
  vwapSeries: Array<number | null>
): VwapStrategyStatus {
  let state: VwapStrategyState = 'NO_SETUP';
  let setupType: 'LONG' | 'SHORT' | null = null;
  let triggerPrice: number | null = null;
  let targetPrice: number | null = null;
  let stopLossPrice: number | null = null;

  let mcHigh: number | null = null;
  let mcLow: number | null = null;
  let tcHigh: number | null = null;
  let tcLow: number | null = null;

  if (symbol !== 'XAUUSD' && !symbol.includes('XAU')) {
    return { state, setupType, triggerPrice, targetPrice, stopLossPrice };
  }

  for (let i = 1; i < candles.length; i++) {
    const c = candles[i];
    const prevC = candles[i - 1];
    const vwap = vwapSeries[i];
    const prevVwap = vwapSeries[i - 1];

    if (vwap === null || prevVwap === null) continue;

    const date = new Date(c.time);
    const hrs = date.getUTCHours();
    const mins = date.getUTCMinutes();
    const timeInMins = hrs * 60 + mins;
    // 00:30 UTC to 06:30 UTC
    const inWindow = timeInMins >= 30 && timeInMins <= 390;

    if (state === 'NO_SETUP' || state === 'INVALIDATED') {
      if (!inWindow) continue;

      // Check Long Mother Candle: Crosses from below and closes STRICTLY ABOVE VWAP
      if (prevC.close <= prevVwap && c.close > vwap) {
        state = 'SETUP_FORMING';
        setupType = 'LONG';
        mcHigh = c.high;
        mcLow = c.low;
        continue;
      }
      // Check Short Mother Candle: Crosses from above and closes STRICTLY BELOW VWAP
      if (prevC.close >= prevVwap && c.close < vwap) {
        state = 'SETUP_FORMING';
        setupType = 'SHORT';
        mcHigh = c.high;
        mcLow = c.low;
        continue;
      }
    } else if (state === 'SETUP_FORMING') {
      // Check Trigger Candle
      if (setupType === 'LONG') {
        if (c.close > vwap && c.low > vwap) {
          // Valid Trigger Candle
          state = 'ORDER_PENDING';
          tcHigh = c.high;
          tcLow = c.low;
          triggerPrice = c.high;
          stopLossPrice = mcLow;
          const risk = triggerPrice - (stopLossPrice ?? 0);
          targetPrice = triggerPrice + risk * 3;
        } else if (c.close < vwap) {
          // Rare Case Mother Candle Short
          setupType = 'SHORT';
          // Mother Candle SL is High of the first candle
          mcHigh = prevC.high; // prevC was the "Long Mother Candle" attempt
          mcLow = c.low; // It forms a bearish structure
        } else {
          state = 'INVALIDATED';
        }
      } else if (setupType === 'SHORT') {
        if (c.close < vwap && c.high < vwap) {
          // Valid Trigger Candle
          state = 'ORDER_PENDING';
          tcHigh = c.high;
          tcLow = c.low;
          triggerPrice = c.low;
          stopLossPrice = mcHigh;
          const risk = (stopLossPrice ?? 0) - triggerPrice;
          targetPrice = triggerPrice - risk * 3;
        } else if (c.close > vwap) {
          // Rare Case Mother Candle Long
          setupType = 'LONG';
          mcLow = prevC.low;
          mcHigh = c.high;
        } else {
          state = 'INVALIDATED';
        }
      }
    } else if (state === 'ORDER_PENDING') {
      if (setupType === 'LONG') {
        if (c.low <= vwap) {
          state = 'INVALIDATED';
          triggerPrice = null;
          targetPrice = null;
          stopLossPrice = null;
        } else if (triggerPrice && c.high > triggerPrice) {
          state = 'ACTIVE_TRADE';
        }
      } else if (setupType === 'SHORT') {
        if (c.high >= vwap) {
          state = 'INVALIDATED';
          triggerPrice = null;
          targetPrice = null;
          stopLossPrice = null;
        } else if (triggerPrice && c.low < triggerPrice) {
          state = 'ACTIVE_TRADE';
        }
      }
    } else if (state === 'ACTIVE_TRADE') {
      // Check if TP or SL hit
      if (setupType === 'LONG') {
        if (stopLossPrice && c.low <= stopLossPrice) {
          state = 'NO_SETUP'; // Trade closed
        } else if (targetPrice && c.high >= targetPrice) {
          state = 'NO_SETUP'; // Trade closed
        }
      } else if (setupType === 'SHORT') {
        if (stopLossPrice && c.high >= stopLossPrice) {
          state = 'NO_SETUP';
        } else if (targetPrice && c.low <= targetPrice) {
          state = 'NO_SETUP';
        }
      }
    }
  }

  // If we end the day or session and it's invalidated, reset to NO_SETUP to clear UI noise,
  // but keep INVALIDATED if we want to show it. The prompt says display 'Invalidated'.

  return { state, setupType, triggerPrice, targetPrice, stopLossPrice };
}
