# StockTool — Smart Market Intelligence

AI-powered stock analysis, market intelligence & trading signals — deployable as a PWA for mobile use.

## Architecture

```
StockTool/
├── client/         → React + Vite frontend (PWA-enabled)
├── server/         → Node.js/Express backend API
└── intelligence/   → AI engine + intelligence API + web dashboard
```

## Tech Stack

### Frontend (`client/`)
- React 18 + Vite
- Tailwind CSS
- React Router
- Recharts + Lightweight Charts
- PWA (installable on mobile)

### Backend (`server/`)
- Node.js + Express
- MongoDB (Atlas or local)
- JWT Authentication
- WebSocket (real-time market data)
- Yahoo Finance + Finnhub integrations

### Intelligence (`intelligence/`)
- TypeScript API with analysis engines
- Python AI engine (FastAPI)
- Redis for caching
- Docker support

## Getting Started

### Backend
```bash
cd server
npm install
# Copy .env.example and fill in your keys
npm start
```

### Frontend
```bash
cd client
npm install
npm run dev
```

### Environment Variables
Create a `.env` file in the `server/` directory:
```
PORT=5000
MONGODB_URI=your_mongo_connection
JWT_SECRET=your_secret
FINNHUB_API_KEY=your_key
OPENAI_API_KEY=your_key
```

## Deployment

- **Backend** → [Render.com](https://render.com) (root dir: `server`)
- **Frontend** → [Vercel](https://vercel.com) (root dir: `client`)

## Mobile (PWA)

Open the deployed URL on your phone:
- **Android:** Tap "Install" when prompted
- **iOS:** Safari → Share → "Add to Home Screen"
