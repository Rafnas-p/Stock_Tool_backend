import 'dotenv/config';
import http from 'http';
import app from './app.js';
import { connectDB } from './config/db.js';
import { attachMarketWebSocket } from './ws/marketWs.js';

const PORT = process.env.PORT || 5000;

async function bootstrap() {
  await connectDB();
  const server = http.createServer(app);
  attachMarketWebSocket(server);
  server.listen(PORT, () => {
    console.log(`API listening on port ${PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start server', err);
  process.exit(1);
});
