import QuoteCache from '../models/QuoteCache.js';
import HistoricalCandle from '../models/HistoricalCandle.js';
import { getCache, setCache } from '../utils/memoryCache.js';
import { normalizeYahooSymbol } from '../utils/symbol.js';
import { yahooChart, yahooSearch, mapUiRangeToYahoo } from './yahooService.js';

const QUOTE_TTL_MS = Number(process.env.QUOTE_CACHE_TTL_MS || 45_000);

export async function searchStocks(query) {
  const key = `search:${query.toLowerCase()}`;
  const hit = getCache(key);
  if (hit) return hit;
  const rows = await yahooSearch(query, 15);
  // Only return NSE/BSE (Indian) stocks
  const indian = rows.filter(
    (r) => r.symbol.endsWith('.NS') || r.symbol.endsWith('.BO') ||
           r.exchange === 'NSE' || r.exchange === 'BSE'
  );
  setCache(key, indian, 20_000);
  return indian;
}

function buildQuoteFromMeta(meta, candles) {
  const last = candles.length ? candles[candles.length - 1] : null;
  const prev = candles.length > 1 ? candles[candles.length - 2] : last;
  const price = last?.close ?? meta.regularMarketPrice ?? meta.previousClose;
  const prevClose = meta.chartPreviousClose ?? meta.previousClose ?? prev?.close ?? price;
  const change = price != null && prevClose != null ? price - prevClose : 0;
  const changePct = prevClose ? (change / prevClose) * 100 : 0;

  return {
    symbol: meta.symbol,
    shortName: meta.shortName || meta.symbol,
    longName: meta.longName || meta.shortName || meta.symbol,
    currency: meta.currency,
    exchangeName: meta.exchangeName,
    regularMarketPrice: price,
    regularMarketChange: change,
    regularMarketChangePercent: changePct,
    regularMarketDayHigh: meta.regularMarketDayHigh,
    regularMarketDayLow: meta.regularMarketDayLow,
    fiftyTwoWeekHigh: meta.fiftyTwoWeekHigh,
    fiftyTwoWeekLow: meta.fiftyTwoWeekLow,
    regularMarketOpen: meta.regularMarketOpen ?? last?.open,
    regularMarketPreviousClose: prevClose,
    regularMarketVolume: meta.regularMarketVolume ?? last?.volume,
    marketCap: meta.marketCap,
    quoteTime: meta.regularMarketTime ? meta.regularMarketTime * 1000 : Date.now(),
  };
}

export async function getStockQuote(symbolRaw) {
  const symbol = normalizeYahooSymbol(symbolRaw);
  const now = Date.now();

  const dbHit = await QuoteCache.findOne({ symbol, expiresAt: { $gt: new Date(now) } });
  if (dbHit?.payload) return dbHit.payload;

  const memKey = `quote:${symbol}`;
  const mem = getCache(memKey);
  if (mem) return mem;

  let meta, candles;
  try {
    const { range, interval } = mapUiRangeToYahoo('1M');
    const res = await yahooChart(symbol, range, interval);
    meta = res.meta;
    candles = res.candles;
  } catch (err) {
    if (err.status === 404 && !symbol.includes('.')) {
      return getStockQuote(`${symbol}.NS`);
    }
    throw err;
  }
  const payload = buildQuoteFromMeta(meta, candles);

  await QuoteCache.findOneAndUpdate(
    { symbol },
    {
      symbol,
      payload,
      expiresAt: new Date(now + QUOTE_TTL_MS),
    },
    { upsert: true }
  );
  setCache(memKey, payload, QUOTE_TTL_MS);
  return payload;
}

export async function getHistory(symbolRaw, uiRange) {
  const symbol = normalizeYahooSymbol(symbolRaw);
  const { range, interval } = mapUiRangeToYahoo(uiRange || '1M');
  const rangeKey = `${uiRange || '1M'}`;

  const staleBefore = cacheStaleMs(uiRange);
  const since = new Date(Date.now() - staleBefore);

  const existing = await HistoricalCandle.find({
    symbol,
    interval,
    rangeKey,
    updatedAt: { $gte: since },
  })
    .sort({ t: 1 })
    .lean();

  if (existing.length > 10) {
    const candles = existing.map((c) => ({
      time: c.t,
      open: c.o,
      high: c.h,
      low: c.l,
      close: c.c,
      volume: c.v,
    }));
    return { meta: { symbol, cached: true }, candles };
  }

  let meta, candles;
  try {
    const res = await yahooChart(symbol, range, interval);
    meta = res.meta;
    candles = res.candles;
  } catch (err) {
    if (err.status === 404 && !symbol.includes('.')) {
      return getHistory(`${symbol}.NS`, uiRange);
    }
    throw err;
  }
  const bulk = candles.map((row) => ({
    updateOne: {
      filter: { symbol, interval, rangeKey, t: row.time },
      update: {
        $set: {
          symbol,
          interval,
          rangeKey,
          t: row.time,
          o: row.open,
          h: row.high,
          l: row.low,
          c: row.close,
          v: row.volume,
        },
      },
      upsert: true,
    },
  }));
  if (bulk.length) {
    await HistoricalCandle.bulkWrite(bulk, { ordered: false });
  }

  return {
    meta,
    candles: candles.map((row) => ({
      time: row.time,
      open: row.open,
      high: row.high,
      low: row.low,
      close: row.close,
      volume: row.volume,
    })),
  };
}

function cacheStaleMs(uiRange) {
  switch (uiRange) {
    case '1D':
      return 60_000;
    case '1W':
      return 5 * 60_000;
    case '1M':
      return 15 * 60_000;
    case '1Y':
    case '5Y':
      return 60 * 60_000;
    default:
      return 15 * 60_000;
  }
}
