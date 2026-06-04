import mongoose from 'mongoose';
import { env } from './config/env.js';
import { startServer } from './app.js';

async function main() {
  if (env.enableMongo) {
    try {
      await mongoose.connect(env.mongoUri);
      console.error('[intelligence-api] MongoDB connected');
    } catch {
      console.error('[intelligence-api] MongoDB unavailable — continuing without persistence');
    }
  }
  await startServer();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
