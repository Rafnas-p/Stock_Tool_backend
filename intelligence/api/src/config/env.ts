import dotenv from 'dotenv';

dotenv.config();

const num = (v: string | undefined, d: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : d;
};

export const env = {
  port: num(process.env.INTELLIGENCE_API_PORT, 4100),
  redisUrl: process.env.REDIS_URL ?? 'redis://127.0.0.1:6379',
  mongoUri: process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/stocktool_intelligence',
  aiEngineUrl: process.env.AI_ENGINE_URL ?? 'http://127.0.0.1:8100',
  candlePollMs: num(process.env.CANDLE_POLL_MS, 15000),
  enableMongo: process.env.MONGODB_ENABLED !== 'false',
};
