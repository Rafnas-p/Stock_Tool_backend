/** Mirrors API `IntelligenceSnapshot` for the dashboard. */
export type MarketClassification =
  | 'STRONG_BUY'
  | 'BUY'
  | 'WAIT'
  | 'NO_TRADE'
  | 'SELL'
  | 'STRONG_SELL'
  | 'REVERSAL_ALERT';

export interface OHLCV {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface ProbabilisticProjectionPoint {
  time: number;
  p50: number;
  p10: number;
  p90: number;
}

export interface AlternateScenario {
  id: string;
  label: string;
  probability: number;
  narrative: string;
  bias: 'bullish' | 'bearish' | 'neutral';
}

export interface ShortSellReason {
  code: string;
  message: string;
}

export interface ShortSellAnalysis {
  score: number;
  isPerfectTime: boolean;
  reasons: ShortSellReason[];
}

export type VwapStrategyState = 'NO_SETUP' | 'SETUP_FORMING' | 'ORDER_PENDING' | 'ACTIVE_TRADE' | 'INVALIDATED';

export interface VwapStrategyStatus {
  state: VwapStrategyState;
  setupType: 'LONG' | 'SHORT' | null;
  triggerPrice: number | null;
  targetPrice: number | null;
  stopLossPrice: number | null;
}

export interface IntelligenceSnapshot {
  symbol: string;
  asOf: number;
  candle: OHLCV;
  classification: MarketClassification;
  confidence01: number;
  tradeQuality01: number;
  riskScore01: number;
  relVolume: number | null;
  reasons: string[];
  indicators: {
    vwap: number | null;
    ema9: number | null;
    ema21: number | null;
    rsi14: number | null;
    macd: { line: number | null; signal: number | null; hist: number | null };
    adx14: number | null;
    atr14: number | null;
    bb: { upper: number | null; middle: number | null; lower: number | null };
    relVolume: number | null;
  };
  structure: {
    support: number[];
    resistance: number[];
    breakoutZones: { level: number; kind: 'resistance_break' | 'support_break' }[];
  };
  regime: {
    label: 'trend' | 'sideways' | 'volatile' | 'unknown';
    adxHint: number | null;
    atrPct: number | null;
  };
  benchmarkTrend: { symbol: string; changePct: number; regime: string } | null;
  sector: { sector: string; strength: number } | null;
  sentiment: { score: number; headline: string };
  projection: {
    horizonBars: number;
    paths: ProbabilisticProjectionPoint[];
    scenarios: AlternateScenario[];
  };
  execution: {
    suggestedStop: number | null;
    targets: number[];
  };
  alerts: string[];
  shortSellAnalysis?: ShortSellAnalysis;
  vwapStrategy?: VwapStrategyStatus;
}
