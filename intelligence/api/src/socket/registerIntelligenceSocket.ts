import type { Server as HttpServer } from 'http';
import type { Socket } from 'socket.io';
import { Server } from 'socket.io';
import type { IntelligenceSnapshot } from '../types/domain.js';
import { fetchYahooCandles } from '../services/candleFeed.js';
import { runIntradayPipeline } from '../pipelines/intradayPipeline.js';
import { cacheSetJson } from '../services/redis.js';
import {
  attachAnalysisWorker,
  createAnalysisQueue,
  enqueueAnalysis,
} from '../queues/analysisQueue.js';
import { env } from '../config/env.js';

interface SocketData {
  intelSymbols?: Set<string>;
}

function parseSymbol(raw: unknown): string | null {
  const sym =
    typeof raw === 'string'
      ? raw
      : raw && typeof raw === 'object' && 'symbol' in raw
        ? String((raw as { symbol?: string }).symbol || '')
        : '';
  const s = sym.trim().toUpperCase();
  return s || null;
}

export function registerIntelligenceSocket(httpServer: HttpServer) {
  const io = new Server(httpServer, {
    cors: { origin: true, credentials: true },
    path: '/socket.io',
  });

  const analysisQueue = createAnalysisQueue();
  const refCounts = new Map<string, number>();

  const addRef = (symbol: string) => {
    refCounts.set(symbol, (refCounts.get(symbol) || 0) + 1);
  };

  const removeRef = (symbol: string) => {
    const n = (refCounts.get(symbol) || 0) - 1;
    if (n <= 0) refCounts.delete(symbol);
    else refCounts.set(symbol, n);
  };

  const broadcast = (snap: IntelligenceSnapshot) => {
    io.to(snap.symbol).emit('intel:snapshot', snap);
  };

  attachAnalysisWorker(broadcast);

  io.on('connection', (socket: Socket) => {
    const data = socket.data as SocketData;
    data.intelSymbols = new Set();

    socket.on('intel:subscribe', async (raw: unknown) => {
      const symbol = parseSymbol(raw);
      if (!symbol) return;
      if (!data.intelSymbols!.has(symbol)) {
        data.intelSymbols!.add(symbol);
        addRef(symbol);
      }
      socket.join(symbol);

      const run = async () => {
        try {
          const candles = await fetchYahooCandles(symbol, '1d', '1m');
          if (candles.length < 40) return;
          const snap = await runIntradayPipeline(symbol, candles);
          await cacheSetJson(`intel:${symbol}`, snap, 60);
          socket.emit('intel:snapshot', snap);
        } catch {
          /* ignore */
        }
      };

      await run();
      await enqueueAnalysis(analysisQueue, symbol);
    });

    socket.on('intel:unsubscribe', (raw: unknown) => {
      const symbol = parseSymbol(raw);
      if (!symbol) return;
      socket.leave(symbol);
      if (data.intelSymbols?.delete(symbol)) removeRef(symbol);
    });

    socket.on('disconnect', () => {
      for (const s of data.intelSymbols || []) {
        removeRef(s);
      }
      data.intelSymbols?.clear();
    });
  });

  setInterval(async () => {
    for (const symbol of refCounts.keys()) {
      await enqueueAnalysis(analysisQueue, symbol);
    }
  }, env.candlePollMs);

  return io;
}
