import { Queue, Worker } from 'bullmq';
import type { IntelligenceSnapshot } from '../types/domain.js';
import { bullConnection, cacheSetJson } from '../services/redis.js';
import { fetchYahooCandles } from '../services/candleFeed.js';
import { runIntradayPipeline } from '../pipelines/intradayPipeline.js';

const QUEUE = 'intraday-analysis';

export type AnalyzeJob = { symbol: string };

export function createAnalysisQueue(): Queue<AnalyzeJob> | null {
  try {
    return new Queue<AnalyzeJob>(QUEUE, { connection: bullConnection() });
  } catch {
    return null;
  }
}

export function attachAnalysisWorker(
  onSnapshot: (snap: IntelligenceSnapshot) => void
): Worker<AnalyzeJob> | null {
  try {
    const worker = new Worker<AnalyzeJob>(
      QUEUE,
      async (job) => {
        const symbol = String(job.data.symbol || '').toUpperCase();
        const candles = await fetchYahooCandles(symbol, '1d', '1m');
        if (candles.length < 40) return null;
        const snap = await runIntradayPipeline(symbol, candles);
        await cacheSetJson(`intel:${symbol}`, snap, 60);
        onSnapshot(snap);
        return snap;
      },
      { connection: bullConnection(), concurrency: 2 }
    );
    return worker;
  } catch {
    return null;
  }
}

export async function enqueueAnalysis(q: Queue<AnalyzeJob> | null, symbol: string): Promise<void> {
  if (!q) return;
  await q.add('analyze', { symbol: symbol.toUpperCase() }, { removeOnComplete: 50, removeOnFail: 50 });
}
