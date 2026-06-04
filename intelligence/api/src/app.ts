import express from 'express';
import http from 'http';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import { env } from './config/env.js';
import { registerIntelligenceSocket } from './socket/registerIntelligenceSocket.js';
import { fetchYahooCandles } from './services/candleFeed.js';
import { runIntradayPipeline } from './pipelines/intradayPipeline.js';
import { cacheGetJson } from './services/redis.js';
import type { IntelligenceSnapshot } from './types/domain.js';

export function createApp() {
  const app = express();
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(cors({ origin: true, credentials: true }));
  app.use(compression());
  app.use(express.json({ limit: '1mb' }));

  app.get('/health', (_req, res) => {
    res.json({ ok: true, service: 'intelligence-api', ts: Date.now() });
  });

  app.get('/api/v1/candles/:symbol', async (req, res) => {
    const symbol = String(req.params.symbol || '').toUpperCase();
    try {
      const candles = await fetchYahooCandles(symbol, '1d', '1m');
      res.json({ symbol, candles });
    } catch (e) {
      res.status(500).json({ error: String(e) });
    }
  });

  app.get('/api/v1/intelligence/:symbol', async (req, res) => {
    const symbol = String(req.params.symbol || '').toUpperCase();
    try {
      const cached = await cacheGetJson<IntelligenceSnapshot>(`intel:${symbol}`);
      if (cached) return res.json(cached);
      const candles = await fetchYahooCandles(symbol, '1d', '1m');
      if (candles.length < 40) return res.status(404).json({ error: 'insufficient_data' });
      const snap = await runIntradayPipeline(symbol, candles);
      res.json(snap);
    } catch (e) {
      res.status(500).json({ error: String(e) });
    }
  });

  return app;
}

export async function startServer() {
  const app = createApp();
  const server = http.createServer(app);
  registerIntelligenceSocket(server);
  await new Promise<void>((resolve) => {
    server.listen(env.port, () => resolve());
  });
  console.error(`[intelligence-api] listening on :${env.port}`);
}
