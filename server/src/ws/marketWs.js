import { WebSocketServer } from 'ws';
import { normalizeYahooSymbol } from '../utils/symbol.js';
import { yahooChart } from '../services/yahooService.js';
import { getStockQuote } from '../services/stockService.js';
import { getMarketIntelligence } from '../services/marketIntelligence.js';

const POLL_MS = Math.max(5000, Number(process.env.WS_POLL_MS || 15000));
const XAUUSD_POLL_MS = Math.max(10000, Number(process.env.XAUUSD_POLL_MS || 30000));
const XAUUSD_YAHOO = 'GC=F';

// ─── VWAP Strategy Engine (server-side for WS push) ───────────────────────────
function computeVwap(candles) {
  let pv = 0, vol = 0;
  return candles.map((c) => {
    const tp = (c.high + c.low + c.close) / 3;
    pv += tp * (c.volume || 1);
    vol += c.volume || 1;
    return vol > 0 ? pv / vol : null;
  });
}

function runVwapStrategy(candles, vwapSeries) {
  const inWindow = (ts) => {
    const d = new Date(ts * 1000);
    const m = d.getUTCHours() * 60 + d.getUTCMinutes();
    return m >= 30 && m <= 390;
  };

  let state = 'NO_SETUP', setupType = null;
  let mcHigh = null, mcLow = null;
  let triggerPrice = null, targetPrice = null, stopLossPrice = null;

  for (let i = 1; i < candles.length; i++) {
    const c = candles[i], prev = candles[i - 1];
    const vwap = vwapSeries[i], prevVwap = vwapSeries[i - 1];
    if (vwap == null || prevVwap == null) continue;

    if ((state === 'NO_SETUP' || state === 'INVALIDATED') && !inWindow(c.time)) continue;

    if (state === 'NO_SETUP' || state === 'INVALIDATED') {
      if (prev.close <= prevVwap && c.close > vwap) {
        state = 'SETUP_FORMING'; setupType = 'LONG'; mcHigh = c.high; mcLow = c.low;
      } else if (prev.close >= prevVwap && c.close < vwap) {
        state = 'SETUP_FORMING'; setupType = 'SHORT'; mcHigh = c.high; mcLow = c.low;
      }
    } else if (state === 'SETUP_FORMING') {
      if (setupType === 'LONG') {
        if (c.close > vwap && c.low > vwap) {
          state = 'ORDER_PENDING'; triggerPrice = c.high; stopLossPrice = mcLow;
          targetPrice = triggerPrice + (triggerPrice - stopLossPrice) * 3;
        } else if (c.close < vwap) {
          setupType = 'SHORT'; mcHigh = prev.high; mcLow = c.low;
        } else { state = 'INVALIDATED'; }
      } else {
        if (c.close < vwap && c.high < vwap) {
          state = 'ORDER_PENDING'; triggerPrice = c.low; stopLossPrice = mcHigh;
          targetPrice = triggerPrice - (stopLossPrice - triggerPrice) * 3;
        } else if (c.close > vwap) {
          setupType = 'LONG'; mcLow = prev.low; mcHigh = c.high;
        } else { state = 'INVALIDATED'; }
      }
    } else if (state === 'ORDER_PENDING') {
      if (setupType === 'LONG') {
        if (c.low <= vwap) { state = 'INVALIDATED'; triggerPrice = null; targetPrice = null; stopLossPrice = null; }
        else if (c.high > triggerPrice) { state = 'ACTIVE_TRADE'; }
      } else {
        if (c.high >= vwap) { state = 'INVALIDATED'; triggerPrice = null; targetPrice = null; stopLossPrice = null; }
        else if (c.low < triggerPrice) { state = 'ACTIVE_TRADE'; }
      }
    } else if (state === 'ACTIVE_TRADE') {
      if (setupType === 'LONG') {
        if (c.low <= stopLossPrice || c.high >= targetPrice) {
          state = 'NO_SETUP'; triggerPrice = null; targetPrice = null; stopLossPrice = null;
        }
      } else {
        if (c.high >= stopLossPrice || c.low <= targetPrice) {
          state = 'NO_SETUP'; triggerPrice = null; targetPrice = null; stopLossPrice = null;
        }
      }
    }
  }

  const last = candles[candles.length - 1];
  return {
    state, setupType, triggerPrice, targetPrice, stopLossPrice,
    currentPrice: last?.close ?? null,
    currentVwap: vwapSeries[vwapSeries.length - 1] ?? null,
  };
}
// ──────────────────────────────────────────────────────────────────────────────

/** @param {import('http').Server} server */
export function attachMarketWebSocket(server) {
  const wss = new WebSocketServer({ server, path: '/ws' });

  /** symbol -> count */
  const subs = new Map();
  /** ws -> Set<symbol> */
  const clientSubs = new WeakMap();
  /** ws Set for XAUUSD subscribers */
  const xauusdSubs = new Set();
  /** ws Set for dashboard subscribers */
  const dashboardSubs = new Set();

  function addSub(ws, sym) {
    const s = normalizeYahooSymbol(sym);
    subs.set(s, (subs.get(s) || 0) + 1);
    let set = clientSubs.get(ws);
    if (!set) { set = new Set(); clientSubs.set(ws, set); }
    set.add(s);
  }

  function removeClient(ws) {
    const set = clientSubs.get(ws);
    if (set) {
      for (const s of set) {
        const n = (subs.get(s) || 1) - 1;
        if (n <= 0) subs.delete(s);
        else subs.set(s, n);
      }
      clientSubs.delete(ws);
    }
    xauusdSubs.delete(ws);
    dashboardSubs.delete(ws);
  }

  async function pushTick(symbol) {
    try {
      const [chart, quote] = await Promise.all([
        yahooChart(symbol, '1d', '1m'),
        getStockQuote(symbol),
      ]);
      const candles = chart.candles || [];
      const last = candles.length ? candles[candles.length - 1] : null;
      const payload = JSON.stringify({
        type: 'tick',
        symbol,
        t: Date.now(),
        candle: last,
        quote: {
          regularMarketPrice: quote.regularMarketPrice,
          regularMarketChangePercent: quote.regularMarketChangePercent,
          regularMarketVolume: quote.regularMarketVolume,
          quoteTime: quote.quoteTime,
        },
      });
      wss.clients.forEach((ws) => {
        if (ws.readyState !== 1) return;
        const set = clientSubs.get(ws);
        if (set?.has(symbol)) ws.send(payload);
      });
    } catch (err) {
      const msg = JSON.stringify({ type: 'error', symbol, message: err?.message || 'tick_failed' });
      wss.clients.forEach((ws) => {
        if (ws.readyState !== 1) return;
        const set = clientSubs.get(ws);
        if (set?.has(symbol)) ws.send(msg);
      });
    }
  }

  async function pushXauusdUpdate() {
    if (xauusdSubs.size === 0) return;
    try {
      const { candles } = await yahooChart(XAUUSD_YAHOO, '1d', '5m');
      const vwapSeries = computeVwap(candles);
      const strategy = runVwapStrategy(candles, vwapSeries);
      const last = candles[candles.length - 1];
      const recentCandles = candles.slice(-60).map((c, i) => ({
        ...c,
        vwap: vwapSeries[candles.length - 60 + i] ?? null,
      }));

      const payload = JSON.stringify({
        type: 'xauusd_update',
        t: Date.now(),
        strategy,
        candle: last,
        recentCandles,
      });

      xauusdSubs.forEach((ws) => {
        if (ws.readyState === 1) ws.send(payload);
      });
    } catch (err) {
      const msg = JSON.stringify({ type: 'xauusd_error', message: err?.message || 'fetch_failed' });
      xauusdSubs.forEach((ws) => { if (ws.readyState === 1) ws.send(msg); });
    }
  }

  // Poll regular symbols
  setInterval(async () => {
    const symbols = [...subs.keys()];
    for (const sym of symbols) {
      await pushTick(sym);
      await new Promise((r) => setTimeout(r, 400));
    }
  }, POLL_MS);

  // Poll XAUUSD strategy
  setInterval(pushXauusdUpdate, XAUUSD_POLL_MS);

  // ─── Dashboard Intelligence Push ───────────────────────────────────────────────
  async function pushDashboardUpdate() {
    if (dashboardSubs.size === 0) return;
    try {
      const intelligence = await getMarketIntelligence();
      const payload = JSON.stringify({
        type: 'dashboard_update',
        t: Date.now(),
        intelligence: {
          strength: intelligence.strength,
          breadth: intelligence.breadth,
          rush: intelligence.rush,
          reversal: intelligence.reversal,
          sectors: { rotations: intelligence.sectors?.rotations || [] },
          regime: intelligence.regime,
        },
      });
      dashboardSubs.forEach((ws) => {
        if (ws.readyState === 1) ws.send(payload);
      });
    } catch (err) {
      const msg = JSON.stringify({ type: 'dashboard_error', message: err?.message || 'fetch_failed' });
      dashboardSubs.forEach((ws) => { if (ws.readyState === 1) ws.send(msg); });
    }
  }

  setInterval(pushDashboardUpdate, 30_000);

  wss.on('connection', (ws) => {
    ws.send(JSON.stringify({ type: 'hello', pollMs: POLL_MS }));
    ws.on('message', (raw) => {
      let msg;
      try { msg = JSON.parse(String(raw)); } catch { return; }

      if (msg?.type === 'subscribe' && msg.symbol) {
        addSub(ws, msg.symbol);
        ws.send(JSON.stringify({ type: 'subscribed', symbol: normalizeYahooSymbol(msg.symbol) }));
        pushTick(normalizeYahooSymbol(msg.symbol));
      }
      if (msg?.type === 'unsubscribe' && msg.symbol) {
        const s = normalizeYahooSymbol(msg.symbol);
        const set = clientSubs.get(ws);
        if (set?.has(s)) {
          set.delete(s);
          const n = (subs.get(s) || 1) - 1;
          if (n <= 0) subs.delete(s); else subs.set(s, n);
        }
      }

      // XAUUSD strategy subscription
      if (msg?.type === 'subscribe_xauusd') {
        xauusdSubs.add(ws);
        ws.send(JSON.stringify({ type: 'xauusd_subscribed' }));
        pushXauusdUpdate(); // immediate first push
      }
      if (msg?.type === 'unsubscribe_xauusd') {
        xauusdSubs.delete(ws);
      }

      // Dashboard intelligence subscription
      if (msg?.type === 'subscribe_dashboard') {
        dashboardSubs.add(ws);
        ws.send(JSON.stringify({ type: 'dashboard_subscribed' }));
        pushDashboardUpdate(); // immediate first push
      }
      if (msg?.type === 'unsubscribe_dashboard') {
        dashboardSubs.delete(ws);
      }
    });
    ws.on('close', () => removeClient(ws));
  });

  return wss;
}
