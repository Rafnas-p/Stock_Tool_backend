import axios from 'axios';
import type { OHLCV } from '../types/domain.js';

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

/** Pull intraday candles for indicator/prediction engines (replace with licensed feed in production). */
export async function fetchYahooCandles(symbol: string, range = '1d', interval = '1m'): Promise<OHLCV[]> {
  const sym = encodeURIComponent(symbol);
  const url = `${BASE}/v8/finance/chart/${sym}?range=${range}&interval=${interval}`;
  const { status, data } = await client.get(url);
  if (status !== 200 || !data?.chart?.result?.[0]) return [];
  const r = data.chart.result[0];
  const ts = r.timestamp || [];
  const q = r.indicators?.quote?.[0] || {};
  const candles: OHLCV[] = [];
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
      open: o ?? c ?? 0,
      high: h ?? c ?? 0,
      low: l ?? c ?? 0,
      close: c ?? o ?? 0,
      volume: v ?? 0,
    });
  }
  return candles;
}
