import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api/client.js';
import StockChart from '../components/charts/StockChart.jsx';
import { Skeleton } from '../components/Skeleton.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useWatchlist } from '../context/WatchlistContext.jsx';
import { AiIntelligence } from '../components/AiIntelligence.jsx';
import IntradayIndicatorPanel from '../components/IntradayIndicatorPanel.jsx';
import Last15MinFlowPanel from '../components/Last15MinFlowPanel.jsx';
import ScenarioPanel from '../components/scenarios/ScenarioPanel.jsx';
import { useMarketSocket } from '../hooks/useMarketSocket.js';

const RANGES = ['1D', '1W', '1M', '1Y', '5Y'];

function Stat({ label, value }) {
  return (
    <div className="rounded-xl bg-white/5 px-3 py-2">
      <p className="text-[11px] uppercase tracking-wide text-groww-muted">{label}</p>
      <p className="text-sm font-semibold text-white">{value ?? '—'}</p>
    </div>
  );
}

const NewsItem = memo(function NewsItem({ n }) {
  const chip =
    n.sentiment === 'positive'
      ? 'text-groww-accent'
      : n.sentiment === 'negative'
        ? 'text-groww-danger'
        : 'text-groww-muted';
  return (
    <a
      href={n.url}
      target="_blank"
      rel="noreferrer"
      className="block rounded-xl border border-transparent px-3 py-2 transition hover:border-groww-border hover:bg-white/5"
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-medium text-white">{n.headline}</p>
        {n.sentiment && (
          <span className={`shrink-0 text-[10px] font-bold uppercase ${chip}`}>{n.sentiment}</span>
        )}
      </div>
      <p className="text-xs text-groww-muted">{n.source}</p>
    </a>
  );
});

export default function StockDetail() {
  const { symbol: raw } = useParams();
  const symbol = useMemo(() => decodeURIComponent(raw || ''), [raw]);
  const { isAuthed } = useAuth();
  const { symbols, add } = useWatchlist();

  const [quote, setQuote] = useState(null);
  const [range, setRange] = useState('1M');
  const [chartType, setChartType] = useState('candle');
  const [bundle, setBundle] = useState(null);
  const [analysis, setAnalysis] = useState(null);
  const [scenarioData, setScenarioData] = useState(null);
  const [scenarioLoading, setScenarioLoading] = useState(true);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [analysisErr, setAnalysisErr] = useState('');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setErr('');
    (async () => {
      try {
        const [qRes, hRes, aRes, sRes] = await Promise.all([
          api.get(`/stocks/${encodeURIComponent(symbol)}`),
          api.get(`/stocks/${encodeURIComponent(symbol)}/history`, {
            params: { range, indicators: '1' },
          }),
          api.get(`/stocks/${encodeURIComponent(symbol)}/analysis`, {
            params: { range: '1W' },
          }),
          api.get(`/stocks/${encodeURIComponent(symbol)}/scenarios`).catch(() => ({ data: null })),
        ]);
        if (cancelled) return;
        setQuote(qRes.data?.data);
        setBundle(hRes.data?.data);
        setAnalysis(aRes.data?.data);
        setScenarioData(sRes.data?.data || null);
        setScenarioLoading(false);
        setAnalysisErr('');
      } catch (e) {
        if (!cancelled) {
          const msg = e?.response?.data?.message || e.message || 'Failed to load';
          if (String(e?.config?.url || '').includes('/analysis')) setAnalysisErr(msg);
          else setErr(msg);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [symbol, range]);

  const onWsTick = useCallback(
    (msg) => {
      if (!msg?.candle) return;
      setBundle((prev) => {
        if (!prev?.candles?.length) return prev;
        const arr = [...prev.candles];
        const lc = msg.candle;
        const ix = arr.findIndex((c) => c.time === lc.time);
        if (ix >= 0) arr[ix] = { ...arr[ix], ...lc };
        else arr.push(lc);
        arr.sort((a, b) => a.time - b.time);
        return { ...prev, candles: arr };
      });
      if (msg.quote) {
        setQuote((q) =>
          q
            ? {
              ...q,
              regularMarketPrice: msg.quote.regularMarketPrice ?? q.regularMarketPrice,
              regularMarketChangePercent:
                msg.quote.regularMarketChangePercent ?? q.regularMarketChangePercent,
              regularMarketVolume: msg.quote.regularMarketVolume ?? q.regularMarketVolume,
              quoteTime: msg.quote.quoteTime ?? q.quoteTime,
            }
            : q
        );
      }
    },
    []
  );

  useMarketSocket(symbol, range === '1D', onWsTick);

  const onWatch = useCallback(async () => {
    if (!isAuthed) return;
    await add(symbol);
  }, [add, isAuthed, symbol]);

  const inList = symbols.includes(symbol.toUpperCase());

  if (!symbol) {
    return <p className="text-groww-muted">Invalid symbol</p>;
  }

  if (err) {
    return (
      <div className="glass rounded-2xl p-6 text-sm text-groww-danger">
        {err}{' '}
        <Link to="/" className="text-groww-accent2 underline">
          Home
        </Link>
      </div>
    );
  }

  const candles = bundle?.candles || [];
  const news = bundle?.news || [];
  const newsSent = bundle?.newsSentiment;
  const intraday = bundle?.intraday;
  const session = bundle?.session;
  const summary = bundle?.aiSummary;
  const ind = bundle?.indicators;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          {loading && !quote ? (
            <Skeleton className="h-8 w-48" />
          ) : (
            <>
              <h1 className="text-2xl font-bold text-white">{quote?.longName || symbol}</h1>
              <p className="text-sm text-groww-muted">
                {symbol} · {quote?.exchangeName || '—'}
              </p>
            </>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {isAuthed && (
            <button
              type="button"
              disabled={inList}
              onClick={onWatch}
              className="rounded-xl bg-groww-accent2 px-4 py-2 text-sm font-semibold text-white transition hover:brightness-110 disabled:opacity-40"
            >
              {inList ? 'In watchlist' : 'Add to watchlist'}
            </button>
          )}
        </div>
      </div>

      <div className="glass rounded-2xl p-4">
        {loading && !quote ? (
          <Skeleton className="h-24 w-full" />
        ) : (
          <div className="flex flex-wrap items-end gap-4">
            <div>
              <p className="text-xs text-groww-muted">Live</p>
              <p className="text-3xl font-bold tabular-nums text-white">
                {quote?.regularMarketPrice != null ? quote.regularMarketPrice.toFixed(2) : '—'}
              </p>
              <p
                className={`text-sm font-semibold ${(quote?.regularMarketChangePercent ?? 0) >= 0 ? 'text-groww-accent' : 'text-groww-danger'
                  }`}
              >
                {quote?.regularMarketChangePercent != null
                  ? `${quote.regularMarketChangePercent >= 0 ? '+' : ''}${quote.regularMarketChangePercent.toFixed(2)}%`
                  : ''}
              </p>
            </div>
          </div>
        )}

        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
          <Stat label="Market cap" value={quote?.marketCap != null ? fmtCap(quote.marketCap) : null} />
          <Stat label="Volume" value={quote?.regularMarketVolume != null ? fmtVol(quote.regularMarketVolume) : null} />
          <Stat label="Day high" value={fmtNum(quote?.regularMarketDayHigh)} />
          <Stat label="Day low" value={fmtNum(quote?.regularMarketDayLow)} />
          <Stat label="52W high" value={fmtNum(quote?.fiftyTwoWeekHigh)} />
          <Stat label="52W low" value={fmtNum(quote?.fiftyTwoWeekLow)} />
          <Stat label="Open" value={fmtNum(quote?.regularMarketOpen)} />
          <Stat label="Prev close" value={fmtNum(quote?.regularMarketPreviousClose)} />
        </div>
      </div>

      <div className="glass rounded-2xl p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {RANGES.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${range === r ? 'bg-groww-accent2 text-white' : 'bg-white/5 text-groww-muted hover:text-white'
                  }`}
              >
                {r}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setChartType('candle')}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold ${chartType === 'candle' ? 'bg-white/15 text-white' : 'text-groww-muted'
                }`}
            >
              Candles
            </button>
            <button
              type="button"
              onClick={() => setChartType('line')}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold ${chartType === 'line' ? 'bg-white/15 text-white' : 'text-groww-muted'
                }`}
            >
              Line
            </button>
          </div>
        </div>

        {range === '1D' && !loading && candles.length > 0 && (
          <div className="mb-4">
            <Last15MinFlowPanel candles={candles} wsLive />
          </div>
        )}

        <div className="rounded-2xl bg-white/0">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs font-semibold text-groww-muted">
              Live chart
              {range === '1D' && (
                <span className="ml-2 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                  WebSocket · ~15s Yahoo refresh
                </span>
              )}
            </p>
            {analysis?.levels && (
              <div className="flex gap-3 text-[10px]">
                {analysis.levels.support?.slice(-2).map((s, i) => (
                  <span key={`s-${i}`} className="text-emerald-300">
                    S{i + 1}: {s.price?.toFixed(2)}
                  </span>
                ))}
                {analysis.levels.resistance?.slice(0, 2).map((r, i) => (
                  <span key={`r-${i}`} className="text-rose-300">
                    R{i + 1}: {r.price?.toFixed(2)}
                  </span>
                ))}
              </div>
            )}
          </div>
          {loading ? (
            <Skeleton className="h-[500px] w-full" />
          ) : (
            <StockChart
              candles={candles}
              chartType={chartType}
              intraday={intraday}
              levels={analysis?.levels}
              currentPrice={quote?.regularMarketPrice}
            />
          )}
        </div>

        <div className="mt-6">
          <ScenarioPanel data={scenarioData} loading={scenarioLoading} />
        </div>

        <div className="mt-6">
          <AiIntelligence analysis={analysis} bundle={bundle} loading={loading} currentPrice={quote?.regularMarketPrice} />
        </div>
      </div>

      {intraday && <IntradayIndicatorPanel intraday={intraday} session={session} />}

      {ind && (
        <div className="glass rounded-2xl p-4">
          <h2 className="text-sm font-semibold text-white">Classic window indicators</h2>
          <p className="mt-2 text-xs text-groww-muted">
            RSI last: {lastNum(ind.rsi)} · EMA20 last: {lastNum(ind.ema20)} · MACD last:{' '}
            {lastNum(ind.macd?.macdLine)}
          </p>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="glass rounded-2xl p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-white">News</h2>
            {newsSent && (
              <span className="text-[11px] text-groww-muted">
                Headline sentiment:{' '}
                <span className="font-semibold text-white">{newsSent.bias}</span> (
                {newsSent.avgScore?.toFixed?.(2) ?? newsSent.avgScore})
              </span>
            )}
          </div>
          <div className="mt-2 max-h-80 divide-y divide-groww-border/50 overflow-auto scroll-thin">
            {news.length === 0 && <p className="text-sm text-groww-muted">No news (add Finnhub key on server for more).</p>}
            {news.map((n, i) => (
              <NewsItem key={`${n.url}-${i}`} n={n} />
            ))}
          </div>
        </section>
        <section className="glass rounded-2xl p-4">
          <h2 className="text-sm font-semibold text-white">Summary</h2>
          {summary?.text ? (
            <p className="mt-2 whitespace-pre-wrap text-sm text-groww-muted">{summary.text}</p>
          ) : (
            <ul className="mt-2 list-inside list-disc space-y-1 text-sm text-groww-muted">
              {(summary?.bullets || []).map((b, i) => (
                <li key={i}>{b}</li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-[11px] text-groww-muted/80">Source: {summary?.source || '—'}</p>
        </section>
      </div>
    </div>
  );
}


function fmtNum(n) {
  if (n == null) return null;
  return Number(n).toLocaleString(undefined, { maximumFractionDigits: 2 });
}

function fmtVol(n) {
  if (n == null) return null;
  if (n >= 1e9) return `${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(2)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(2)}K`;
  return String(n);
}

function fmtCap(n) {
  if (n == null) return null;
  if (n >= 1e12) return `${(n / 1e12).toFixed(2)}T`;
  if (n >= 1e9) return `${(n / 1e9).toFixed(2)}B`;
  return `${(n / 1e6).toFixed(2)}M`;
}

function lastNum(arr) {
  if (!arr?.length) return '—';
  for (let i = arr.length - 1; i >= 0; i--) {
    const v = arr[i];
    if (v != null && Number.isFinite(v)) return v.toFixed(2);
  }
  return '—';
}
