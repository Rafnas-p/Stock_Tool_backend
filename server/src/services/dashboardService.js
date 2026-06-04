import { getCache, setCache } from '../utils/memoryCache.js';
import { yahooChart } from './yahooService.js';

const INDICES = [
  { label: 'NIFTY 50', symbol: '^NSEI' },
  { label: 'BANK NIFTY', symbol: '^NSEBANK' },
  { label: 'SENSEX', symbol: '^BSESN' },
  { label: 'FIN NIFTY', symbol: '^CNXFIN' },
  { label: 'INDIA VIX', symbol: '^CBOEIND' },
];

const INDIAN_STOCKS = [
  'RELIANCE.NS', 'TCS.NS', 'HDFCBANK.NS', 'ICICIBANK.NS', 'INFY.NS',
  'HINDUNILVR.NS', 'ITC.NS', 'SBIN.NS', 'BHARTIARTL.NS', 'KOTAKBANK.NS',
  'LT.NS', 'AXISBANK.NS', 'ASIANPAINT.NS', 'MARUTI.NS', 'SUNPHARMA.NS',
  'TITAN.NS', 'BAJFINANCE.NS', 'WIPRO.NS', 'ULTRACEMCO.NS', 'NESTLEIND.NS',
  'M&M.NS', 'JSWSTEEL.NS', 'TATASTEEL.NS', 'ADANIENT.NS', 'NTPC.NS',
  'POWERGRID.NS', 'HCLTECH.NS', 'ONGC.NS', 'COALINDIA.NS', 'ADANIPORTS.NS',
  'BAJAJ-AUTO.NS', 'TATACHUM.NS', 'GRASIM.NS', 'TECHM.NS', 'HINDALCO.NS'
];



export async function getIndicesSnapshot() {
  const key = 'dash:indices';
  const hit = getCache(key);
  if (hit) return hit;

  const results = await Promise.all(
    INDICES.map(async ({ label, symbol }) => {
      try {
        const { meta, candles } = await yahooChart(symbol, '2d', '1d');
        const last = candles.at(-1);
        const prev = candles.at(-2) || last;
        const price = last?.close ?? meta.regularMarketPrice;
        const prevClose = meta.chartPreviousClose ?? prev?.close ?? price;
        const pointChange = price != null && prevClose != null ? price - prevClose : 0;
        const chgPct = prevClose ? ((price - prevClose) / prevClose) * 100 : 0;

        // Fetch intraday for day high/low/open
        let dayHigh = last?.high ?? null;
        let dayLow = last?.low ?? null;
        let dayOpen = last?.open ?? null;
        try {
          const intra = await yahooChart(symbol, '1d', '5m');
          if (intra.candles.length > 0) {
            const highs = intra.candles.map(c => c.high).filter(Boolean);
            const lows = intra.candles.map(c => c.low).filter(Boolean);
            dayHigh = highs.length ? Math.max(...highs) : dayHigh;
            dayLow = lows.length ? Math.min(...lows) : dayLow;
            dayOpen = intra.candles[0]?.open ?? dayOpen;
          }
        } catch { /* keep daily values */ }

        return {
          label,
          symbol,
          price,
          pointChange,
          changePercent: chgPct,
          dayHigh,
          dayLow,
          open: dayOpen,
          previousClose: prevClose,
        };
      } catch {
        return { label, symbol, price: null, pointChange: null, changePercent: null, dayHigh: null, dayLow: null, open: null, previousClose: null };
      }
    })
  );

  setCache(key, results, 60_000);
  return results;
}

export async function getMovers() {
  const key = 'dash:movers:v2';
  const hit = getCache(key);
  if (hit) return hit;

  const indianData = await fetchCustomMovers(INDIAN_STOCKS);

  const payload = {
    indian: {
      gainers: indianData.filter(x => x.regularMarketChangePercent > 0).sort((a, b) => b.regularMarketChangePercent - a.regularMarketChangePercent).slice(0, 8),
      losers: indianData.filter(x => x.regularMarketChangePercent < 0).sort((a, b) => a.regularMarketChangePercent - b.regularMarketChangePercent).slice(0, 8),
    },
    trending: await curatedTrending(),
  };

  setCache(key, payload, 120_000);
  return payload;
}



async function fetchCustomMovers(symbols) {
  const results = await Promise.all(
    symbols.map(async (symbol) => {
      try {
        const { meta, candles } = await yahooChart(symbol, '2d', '1d');
        const last = candles.at(-1);
        const prev = candles.at(-2) || last;
        const price = last?.close ?? meta.regularMarketPrice;
        const prevClose = meta.chartPreviousClose ?? prev?.close ?? price;
        const chgPct = prevClose ? ((price - prevClose) / prevClose) * 100 : 0;
        const market = symbol.endsWith('.NS') ? 'NSE' : symbol.endsWith('.BO') ? 'BSE' : 'Indian';
        return {
          symbol,
          shortName: meta.shortName || symbol,
          regularMarketPrice: price,
          regularMarketChangePercent: chgPct,
          market,
        };
      } catch {
        return null;
      }
    })
  );
  return results.filter(Boolean);
}

async function curatedTrending() {
  const symbols = ['RELIANCE.NS', 'TCS.NS', 'INFY.NS', 'HDFCBANK.NS', 'ICICIBANK.NS', 'SBIN.NS'];
  const rows = await Promise.all(
    symbols.map(async (symbol) => {
      try {
        const { meta, candles } = await yahooChart(symbol, '5d', '1d');
        const last = candles.at(-1);
        const prev = candles.at(-2) || last;
        const price = last?.close ?? meta.regularMarketPrice;
        const prevClose = meta.chartPreviousClose ?? prev?.close ?? price;
        const chgPct = prevClose ? ((price - prevClose) / prevClose) * 100 : 0;
        return {
          symbol,
          shortName: meta.shortName || symbol,
          regularMarketPrice: price,
          regularMarketChangePercent: chgPct,
        };
      } catch {
        return null;
      }
    })
  );
  return rows.filter(Boolean);
}


