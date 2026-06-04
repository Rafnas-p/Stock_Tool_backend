import axios from 'axios';

/** Optional Finnhub (free tier) for company news. Requires FINNHUB_API_KEY. */
export async function finnhubCompanyNews(symbol, limit = 12) {
  const key = process.env.FINNHUB_API_KEY;
  if (!key) return [];

  const sym = symbol.split('.')[0].toUpperCase();
  const to = Math.floor(Date.now() / 1000);
  const from = to - 60 * 60 * 24 * 14;
  const url = `https://finnhub.io/api/v1/company-news`;
  const { status, data } = await axios.get(url, {
    params: { symbol: sym, from: unixToYmd(from), to: unixToYmd(to), token: key },
    timeout: 15000,
    validateStatus: () => true,
  });
  if (status !== 200 || !Array.isArray(data)) return [];
  return data.slice(0, limit).map((n) => ({
    headline: n.headline,
    source: n.source,
    url: n.url,
    datetime: n.datetime ? n.datetime * 1000 : null,
    summary: n.summary || '',
  }));
}

function unixToYmd(u) {
  const d = new Date(u * 1000);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
