import axios from 'axios';

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

const client = axios.create({
  timeout: 20000,
  headers: {
    'User-Agent': UA,
    Accept: 'application/json,text/plain,*/*',
  },
  validateStatus: () => true,
});

const BASE = 'https://query1.finance.yahoo.com';

export async function yahooSearch(query, quotesCount = 12) {
  const q = encodeURIComponent(query.trim());
  if (!q) return [];
  const url = `${BASE}/v1/finance/search?q=${q}&quotesCount=${quotesCount}&newsCount=0`;
  const { status, data } = await client.get(url);
  if (status !== 200 || !data) return [];
  const quotes = data.quotes || [];
  return quotes
    .filter((x) => x && x.symbol)
    .map((x) => ({
      symbol: x.symbol,
      shortname: x.shortname || x.symbol,
      longname: x.longname || x.shortname || x.symbol,
      exchange: x.exchange || '',
      type: x.quoteType || '',
    }));
}

/**
 * @param {string} symbol Yahoo symbol e.g. RELIANCE.NS
 * @param {string} range 1d,5d,1mo,3mo,6mo,1y,2y,5y,max
 * @param {string} interval 1m,2m,5m,15m,30m,60m,90m,1h,1d,5d,1wk,1mo,3mo
 */
export async function yahooChart(symbol, range, interval) {
  const sym = encodeURIComponent(symbol);
  const url = `${BASE}/v8/finance/chart/${sym}?range=${range}&interval=${interval}`;
  const { status, data } = await client.get(url);
  if (status !== 200 || !data?.chart?.result?.[0]) {
    const err = data?.chart?.error || { description: 'No chart data' };
    const e = new Error(err.description || 'Chart fetch failed');
    e.status = status === 200 ? 404 : status;
    throw e;
  }
  const r = data.chart.result[0];
  const meta = r.meta || {};
  const ts = r.timestamp || [];
  const q = r.indicators?.quote?.[0] || {};
  const candles = [];
  for (let i = 0; i < ts.length; i++) {
    const t = ts[i];
    const o = q.open?.[i];
    const h = q.high?.[i];
    const l = q.low?.[i];
    const c = q.close?.[i];
    const v = q.volume?.[i];
    if (c == null && o == null) continue;
    candles.push({
      time: t,
      open: o ?? c,
      high: h ?? c,
      low: l ?? c,
      close: c ?? o,
      volume: v ?? 0,
    });
  }
  return { meta, candles };
}

/** Predefined Yahoo screeners (public JSON). */
export async function yahooScreener(scrId) {
  const url = `${BASE}/v1/finance/screener/predefined/saved?scrIds=${encodeURIComponent(scrId)}`;
  const { status, data } = await client.get(url);
  if (status !== 200 || !data?.finance?.result?.[0]?.quotes) return [];
  return data.finance.result[0].quotes.map((q) => ({
    symbol: q.symbol,
    shortName: q.shortName || q.symbol,
    regularMarketPrice: q.regularMarketPrice,
    regularMarketChangePercent: q.regularMarketChangePercent,
    regularMarketVolume: q.regularMarketVolume,
  }));
}

export function mapUiRangeToYahoo(uiRange) {
  switch (uiRange) {
    case '1D':
      return { range: '1d', interval: '5m' };
    case '1W':
      return { range: '5d', interval: '15m' };
    case '1M':
      return { range: '1mo', interval: '1d' };
    case '1Y':
      return { range: '1y', interval: '1d' };
    case '5Y':
      return { range: '5y', interval: '1wk' };
    default:
      return { range: '1mo', interval: '1d' };
  }
}
