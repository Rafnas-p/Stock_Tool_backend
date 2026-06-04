import type { OHLCV, IntelligenceSnapshot, IndexTrendStub, SectorStrengthStub } from '../types/domain.js';
import { processCandles } from '../engines/candleProcessingEngine.js';
import { computeIndicators } from '../engines/indicatorEngine.js';
import { detectRegime, rollingPivotZones } from '../engines/marketRegimeEngine.js';
import { evaluateRisk, suggestStopAndTargets } from '../engines/riskManagementEngine.js';
import { computeSignal } from '../engines/signalEngine.js';
import { fetchRemotePrediction, projectionFromLocalMonteCarlo } from '../engines/predictionEngine.js';
import { getNewsSentiment } from '../engines/newsSentimentEngine.js';
import { buildReasoning } from '../engines/aiReasoningEngine.js';
import { buildAlerts } from '../engines/alertEngine.js';
import { detectShortSellOpportunity } from '../engines/shortSellEngine.js';
import { detectBuyOpportunity } from '../engines/buyEngine.js';
import { analyzeMomentum } from '../engines/momentumEngine.js';
import { rsiSeries, macdSeries, vwapSeries } from '../engines/indicatorEngine.js';
import { analyzeVwapStrategy } from '../engines/vwapStrategyEngine.js';

function stubBenchmark(symbol: string): IndexTrendStub | null {
  const up = symbol.startsWith('^') || symbol.includes('NIFTY');
  return {
    symbol: up ? '^NSEI' : 'USDINR=X',
    changePct: up ? 0.22 : -0.08,
    regime: 'neutral',
  };
}

function stubSector(symbol: string): SectorStrengthStub | null {
  return { sector: symbol.includes('BANK') ? 'Financials' : 'Broad market', strength: 0.52 };
}

export async function runIntradayPipeline(symbol: string, rawCandles: OHLCV[]): Promise<IntelligenceSnapshot> {
  const { candles, relVolume } = processCandles(rawCandles);
  const last = candles[candles.length - 1];
  const ind = computeIndicators(candles);
  const regime = detectRegime(ind.adx14, ind.atr14, last.close);
  const risk = evaluateRisk({
    candles,
    regime,
    relVolume,
    atrPct: regime.atrPct,
  });
  const sig = computeSignal({
    indicators: ind,
    regime,
    risk,
    close: last.close,
    relVolume,
  });

  const pivots = rollingPivotZones(candles);
  const projectionRemote = await fetchRemotePrediction({
    closes: candles.map((c) => c.close),
    highs: candles.map((c) => c.high),
    lows: candles.map((c) => c.low),
    volumes: candles.map((c) => c.volume),
    horizon: 12,
  });
  const projectionLocal = projectionFromLocalMonteCarlo(last.close, ind.atr14, 12);
  const projection = projectionRemote ?? projectionLocal;

  const side =
    sig.classification === 'BUY' || sig.classification === 'STRONG_BUY'
      ? 'long'
      : sig.classification === 'SELL' || sig.classification === 'STRONG_SELL'
        ? 'short'
        : 'long';
  const exec =
    side === 'long'
      ? suggestStopAndTargets('long', last, ind.atr14, pivots.support, pivots.resistance)
      : suggestStopAndTargets('short', last, ind.atr14, pivots.support, pivots.resistance);

  const sentiment = getNewsSentiment(symbol);

  const rsiS = rsiSeries(candles.map(c => c.close));
  const macdS = macdSeries(candles.map(c => c.close));
  const vwapS = vwapSeries(candles);

  const [shortSellAnalysis, buyAnalysis, momentumAnalysis] = await Promise.all([
    detectShortSellOpportunity(candles, { rsi14: rsiS, macdLine: macdS.line, vwap: vwapS }),
    detectBuyOpportunity(candles, { rsi14: rsiS, macdLine: macdS.line, vwap: vwapS }),
    analyzeMomentum(candles),
  ]);

  const vwapStrategy = analyzeVwapStrategy(symbol, candles, vwapS);

  let snapshot: IntelligenceSnapshot = {
    symbol,
    asOf: Date.now(),
    candle: last,
    classification: sig.classification,
    confidence01: sig.confidence01,
    tradeQuality01: sig.tradeQuality01,
    riskScore01: risk.riskScore01,
    relVolume,
    reasons: [],
    indicators: {
      vwap: ind.vwap,
      ema9: ind.ema9,
      ema21: ind.ema21,
      rsi14: ind.rsi14,
      macd: ind.macd,
      adx14: ind.adx14,
      atr14: ind.atr14,
      bb: ind.bb,
      relVolume,
    },
    structure: {
      support: pivots.support,
      resistance: pivots.resistance,
      breakoutZones: [],
    },
    regime: {
      label: regime.label,
      adxHint: regime.adxHint,
      atrPct: regime.atrPct,
    },
    benchmarkTrend: stubBenchmark(symbol),
    sector: stubSector(symbol),
    sentiment: { score: sentiment.score, headline: sentiment.headline },
    projection: {
      horizonBars: 12,
      paths: projection.paths,
      scenarios: projection.scenarios,
    },
    execution: {
      suggestedStop: exec.stop,
      targets: exec.targets,
    },
    alerts: [],
    shortSellAnalysis,
    buyAnalysis,
    momentumAnalysis,
    vwapStrategy,
  };

  snapshot.reasons = buildReasoning(snapshot);
  snapshot.alerts = buildAlerts(symbol, snapshot);

  return snapshot;
}
