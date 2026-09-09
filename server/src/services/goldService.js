/**
 * Gold Service — XAUUSD real spot price + candles
 *
 * Price source strategy (tried in order):
 *   1. Swissquote public quote API — real bid/ask spot, no key needed ✅
 *   2. fawazahmed currency API (CDN) — free, daily updated ✅
 *   3. GC=F futures via Yahoo Finance with basis subtracted
 *
 * Candle source:
 *   1. GC=F (Gold Futures) via Yahoo Finance — best tick data
 *      → For H1/H4/D1 the basis is relatively stable, looks correct on chart
 *      → For M1-M30 we subtract current basis so prices align with spot
 */
import axios from 'axios';
import { getCache, setCache } from '../utils/memoryCache.js';

const YAHOO_BASE  = 'https://query1.finance.yahoo.com/v8/finance/chart';
const YAHOO_BASE2 = 'https://query2.finance.yahoo.com/v8/finance/chart';
const FUTURES_SYM = 'GC=F'; // Gold Futures — reliable candle data

// Map UI timeframe → Yahoo range + interval
const TIMEFRAME_MAP = {
  M1:  { range: '1d',  interval: '1m'  },
  M5:  { range: '5d',  interval: '5m'  },
  M15: { range: '5d',  interval: '15m' },
  M30: { range: '1mo', interval: '30m' },
  H1:  { range: '1mo', interval: '60m' },
  H4:  { range: '3mo', interval: '60m' },
  D1:  { range: '2y',  interval: '1d'  },
};

const YAHOO_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
  'Accept': 'application/json',
  'Referer': 'https://finance.yahoo.com',
};

// ─── Source 1: Swissquote public quote (real live bid/ask) ────────────────
async function fetchSwissquoteSpot() {
  const { data } = await axios.get(
    'https://forex-data-feed.swissquote.com/public-quotes/bboquotes/instrument/XAU/USD',
    { timeout: 6000, headers: { 'Accept': 'application/json', 'User-Agent': 'Mozilla/5.0' } }
  );
  // Returns array of quote objects
  const quote = Array.isArray(data) ? data[0] : data;
  if (!quote?.spreadProfilePrices?.length) throw new Error('No Swissquote data');
  // Use the "standard" spread profile or first available
  const profile = quote.spreadProfilePrices.find(p => p.spreadProfile === 'standard')
    || quote.spreadProfilePrices[0];
  const bid = parseFloat(profile.bid.toFixed(3));
  const ask = parseFloat(profile.ask.toFixed(3));
  const mid = parseFloat(((bid + ask) / 2).toFixed(3));
  return { bid, ask, mid, source: 'Swissquote', ts: quote.ts || Date.now() };
}

// ─── Source 2: fawazahmed CDN currency API (daily, free, no key) ──────────
async function fetchFawazPrice() {
  const { data } = await axios.get(
    'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/xau.json',
    { timeout: 6000, headers: { 'Accept': 'application/json' } }
  );
  const usdPrice = data?.xau?.usd;
  if (!usdPrice || usdPrice < 100) throw new Error('Invalid fawaz XAU price');
  return { mid: parseFloat(usdPrice.toFixed(2)), source: 'fawazahmed', ts: Date.now() };
}

// ─── Source 3: Yahoo GC=F futures chart (latest close) ───────────────────
async function fetchYahooFuturesPrice() {
  const url = `${YAHOO_BASE}/${encodeURIComponent(FUTURES_SYM)}`;
  const { data } = await axios.get(url, {
    params: { range: '1d', interval: '1m', includePrePost: false },
    headers: YAHOO_HEADERS,
    timeout: 10000,
  });
  const result = data?.chart?.result?.[0];
  if (!result) throw new Error('No Yahoo futures data');
  const meta  = result.meta;
  const ohlcv = result.indicators?.quote?.[0] || {};
  const ts    = result.timestamp || [];
  const lastIdx = ts.length - 1;
  const futPrice = ohlcv.close?.[lastIdx] ?? meta.regularMarketPrice;
  if (!futPrice) throw new Error('No futures price in Yahoo response');
  return { futPrice, source: 'GC=F', ts: Date.now() };
}

// ─── Cached spot price ────────────────────────────────────────────────────
// We separately cache the basis (futures - spot) to apply to candle data
async function getSpotDetails() {
  const cacheKey = 'gold:spot:details';
  const hit = getCache(cacheKey);
  if (hit) return hit;

  let bid = null, ask = null, mid = null, source = 'unknown';

  // Try Swissquote first (real-time, most accurate)
  try {
    const sq = await fetchSwissquoteSpot();
    bid = sq.bid; ask = sq.ask; mid = sq.mid; source = sq.source;
    console.log('[GoldService] Swissquote spot:', mid);
  } catch (e) {
    console.warn('[GoldService] Swissquote failed:', e.message);
  }

  // Fallback to fawazahmed (daily price, still accurate for display)
  if (!mid) {
    try {
      const fw = await fetchFawazPrice();
      mid = fw.mid; bid = mid - 0.30; ask = mid + 0.30; source = fw.source;
      console.log('[GoldService] fawazahmed spot:', mid);
    } catch (e) {
      console.warn('[GoldService] fawazahmed failed:', e.message);
    }
  }

  // Last resort: GC=F with rough basis estimate
  if (!mid) {
    try {
      const { futPrice } = await fetchYahooFuturesPrice();
      // Typical contango for gold: $30-45 for ~3 months forward
      mid = parseFloat((futPrice - 38).toFixed(2));
      bid = mid - 0.30; ask = mid + 0.30; source = 'GC=F (estimated spot)';
      console.warn('[GoldService] Using futures-basis estimate:', mid);
    } catch (e) {
      throw new Error('All gold price sources failed: ' + e.message);
    }
  }

  const result = { bid, ask, mid, source };
  setCache(cacheKey, result, 15_000); // 15s
  return result;
}

/** Live XAUUSD spot quote */
export async function getGoldPrice() {
  const cacheKey = 'gold:price:v3';
  const hit = getCache(cacheKey);
  if (hit) return hit;

  // Get spot price
  const spot = await getSpotDetails();

  // Get daily stats from GC=F (open, high, low, prev close) then adjust by basis
  let dayHigh = null, dayLow = null, dayOpen = null, prevClose = null, basis = 0;
  try {
    const url = `${YAHOO_BASE}/${encodeURIComponent(FUTURES_SYM)}`;
    const { data } = await axios.get(url, {
      params: { range: '1d', interval: '1m', includePrePost: false },
      headers: YAHOO_HEADERS,
      timeout: 8000,
    });
    const result = data?.chart?.result?.[0];
    if (result) {
      const meta = result.meta;
      const ohlcv = result.indicators?.quote?.[0] || {};
      const ts = result.timestamp || [];
      const lastIdx = ts.length - 1;
      const futPrice = ohlcv.close?.[lastIdx] ?? meta.regularMarketPrice;
      basis = futPrice && spot.mid ? futPrice - spot.mid : 38;
      dayHigh  = meta.regularMarketDayHigh  ? meta.regularMarketDayHigh  - basis : null;
      dayLow   = meta.regularMarketDayLow   ? meta.regularMarketDayLow   - basis : null;
      dayOpen  = meta.regularMarketOpen     ? meta.regularMarketOpen     - basis : null;
      prevClose = (meta.chartPreviousClose || meta.previousClose)
        ? (meta.chartPreviousClose || meta.previousClose) - basis : null;
    }
  } catch (e) {
    console.warn('[GoldService] Yahoo day stats failed:', e.message);
  }

  const price    = spot.mid;
  const prev     = prevClose ?? price;
  const change   = parseFloat((price - prev).toFixed(2));
  const changePct = prev ? parseFloat(((change / prev) * 100).toFixed(3)) : 0;

  const payload = {
    symbol:    'XAUUSD',
    price:     parseFloat(price.toFixed(2)),
    prevClose: parseFloat(prev.toFixed(2)),
    change,
    changePct,
    high:   dayHigh  ? parseFloat(dayHigh.toFixed(2))  : parseFloat(price.toFixed(2)),
    low:    dayLow   ? parseFloat(dayLow.toFixed(2))   : parseFloat(price.toFixed(2)),
    open:   dayOpen  ? parseFloat(dayOpen.toFixed(2))  : parseFloat(price.toFixed(2)),
    bid:    parseFloat(spot.bid.toFixed(2)),
    ask:    parseFloat(spot.ask.toFixed(2)),
    spread: parseFloat((spot.ask - spot.bid).toFixed(2)).toString(),
    source: spot.source,
    timestamp: Date.now(),
  };

  setCache(cacheKey, payload, 15_000);
  return payload;
}

/** OHLCV candles — from GC=F with spot basis correction for intraday TFs */
export async function getGoldCandles(timeframe = 'H1') {
  const tfCfg   = TIMEFRAME_MAP[timeframe] || TIMEFRAME_MAP['H1'];
  const cacheKey = `gold:candles:v3:${timeframe}`;
  const hit = getCache(cacheKey);
  if (hit) return hit;

  // Fetch GC=F futures candles from Yahoo (most reliable for historical OHLCV)
  let candles = null;
  for (const base of [YAHOO_BASE, YAHOO_BASE2]) {
    try {
      const url = `${base}/${encodeURIComponent(FUTURES_SYM)}`;
      const { data } = await axios.get(url, {
        params: { range: tfCfg.range, interval: tfCfg.interval, includePrePost: false },
        headers: YAHOO_HEADERS,
        timeout: 12000,
      });
      const result = data?.chart?.result?.[0];
      if (!result) continue;
      const ts    = result.timestamp || [];
      const ohlcv = result.indicators?.quote?.[0] || {};

      const raw = ts
        .map((t, i) => ({
          time:   t,
          open:   ohlcv.open?.[i]   ?? null,
          high:   ohlcv.high?.[i]   ?? null,
          low:    ohlcv.low?.[i]    ?? null,
          close:  ohlcv.close?.[i]  ?? null,
          volume: ohlcv.volume?.[i] ?? 0,
        }))
        .filter(c => c.open !== null && c.close !== null && c.high !== null && c.low !== null);

      if (raw.length >= 5) { candles = raw; break; }
    } catch (_) { /* try next base */ }
  }

  if (!candles) throw new Error(`Unable to fetch ${timeframe} candles`);

  // Apply spot basis correction:
  // Get current spot mid and current futures close → compute basis
  // Then shift ALL candle prices down by that basis
  // This makes the chart match live spot prices exactly
  try {
    const [spotDetails] = await Promise.all([getSpotDetails()]);
    const lastFutClose = candles[candles.length - 1].close;
    const basis = lastFutClose - spotDetails.mid;

    if (Math.abs(basis) > 0.5 && Math.abs(basis) < 200) {
      // basis is real — apply adjustment
      candles = candles.map(c => ({
        time:   c.time,
        open:   parseFloat((c.open  - basis).toFixed(2)),
        high:   parseFloat((c.high  - basis).toFixed(2)),
        low:    parseFloat((c.low   - basis).toFixed(2)),
        close:  parseFloat((c.close - basis).toFixed(2)),
        volume: c.volume,
      }));
      console.log(`[GoldService] ${timeframe}: applied basis correction of -${basis.toFixed(2)}`);
    }
  } catch (e) {
    console.warn('[GoldService] Basis correction skipped:', e.message);
  }

  const cacheTtl = ['M1','M5'].includes(timeframe)    ? 30_000
    : ['M15','M30'].includes(timeframe) ? 60_000
    : 120_000;

  setCache(cacheKey, candles, cacheTtl);
  return candles;
}
