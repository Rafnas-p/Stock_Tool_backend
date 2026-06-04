# Intelligence Platform (Indian markets / FX intraday)

Self-contained realtime stack alongside the existing `client` / `server` apps.

## Stack

| Layer | Path | Role |
|-------|------|------|
| API | `intelligence/api` | Express + Socket.IO + Redis cache + BullMQ workers + 10 modular engines |
| Web | `intelligence/web` | React + Vite + TS + Tailwind + Lightweight Charts + Zustand |
| AI | `intelligence/ai-engine` | FastAPI probabilistic projections (quantile bands + scenarios) |

## Quick start

1. **Infrastructure** (Redis strongly recommended for queues/cache):

   ```bash
   docker compose -f intelligence/docker-compose.yml up -d
   ```

2. **API** (`INTELLIGENCE_API_PORT` defaults to `4100`):

   ```bash
   cd intelligence/api
   cp .env.example .env   # optional
   npm install
   npm run dev
   ```

3. **AI engine** (optional — Node falls back to local Monte Carlo if unreachable):

   ```bash
   cd intelligence/ai-engine
   python -m venv .venv
   .venv\Scripts\activate
   pip install -r requirements.txt
   uvicorn app.main:app --reload --port 8100
   ```

4. **Web desk** (proxies `/api` + `/socket.io` to `4100` in dev):

   ```bash
   cd intelligence/web
   npm install
   npm run dev
   ```

   Open `http://localhost:5174`.

## Environment

See `intelligence/api/.env.example` and `intelligence/web/.env.example`.

## Architecture notes

- **Engines** live under `intelligence/api/src/engines/` (candle, indicator, signal, regime, risk, prediction, reasoning, news sentiment stub, strategy, alerts).
- **Pipeline** orchestrates them in `pipelines/intradayPipeline.ts`.
- **Probabilistic projections** use Monte Carlo / quantile envelopes — **no straight-line price targets**.
- **Market data** uses Yahoo Finance chart JSON for `.NS` / `.BO` symbols (replace with licensed NSE/BSE vendor feeds for production compliance).

## Compliance

This scaffold is for engineering evaluation. Trading signals are **not** investment advice. Wire licensed market data and jurisdictional controls before production.
