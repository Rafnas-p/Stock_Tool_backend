/**
 * NewsPanel — Gold news with sentiment, entry signals, and readable layout
 */
import { useState, useEffect, useCallback, useRef } from 'react';

function timeAgo(iso) {
  const s = Math.floor((Date.now() - new Date(iso)) / 1000);
  if (s < 60)    return `${s}s ago`;
  if (s < 3600)  return `${Math.floor(s/60)}m ago`;
  if (s < 86400) return `${Math.floor(s/3600)}h ago`;
  return `${Math.floor(s/86400)}d ago`;
}

function getEntrySignal(sentiment, idx) {
  // First few bullish news → long signal; bearish → short signal
  if (sentiment === 'bullish') return { label: '↑ LONG CUE', cls: 'entry-long' };
  if (sentiment === 'bearish') return { label: '↓ SHORT CUE', cls: 'entry-short' };
  return null;
}

export default function NewsPanel() {
  const [articles, setArticles] = useState([]);
  const [loading, setLoading]   = useState(true);
  const [spinning, setSpinning] = useState(false);
  const [error, setError]       = useState(null);
  const isMounted               = useRef(true);
  const lastFetchTime           = useRef(0);

  const fetchNews = useCallback(async (spin = false) => {
    if (spin && (spinning || loading)) return;
    if (spin) setSpinning(true);
    setError(null);
    try {
      const r = await fetch('/api/gold/news');
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const { articles: a } = await r.json();
      if (!isMounted.current) return;
      setArticles(a || []);
      lastFetchTime.current = Date.now();
    } catch (e) {
      if (isMounted.current) setError(e.message);
    } finally {
      if (isMounted.current) {
        setLoading(false);
        setSpinning(false);
      }
    }
  }, [spinning, loading]);

  useEffect(() => {
    isMounted.current = true;
    fetchNews();

    const id = setInterval(() => {
      if (!document.hidden) fetchNews();
    }, 5 * 60_000);

    const onVisible = () => {
      if (!document.hidden && Date.now() - lastFetchTime.current > 5 * 60_000) {
        fetchNews();
      }
    };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      isMounted.current = false;
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [fetchNews]);

  // Aggregate bias from recent articles
  const bullCount = articles.filter(a => a.sentiment === 'bullish').length;
  const bearCount = articles.filter(a => a.sentiment === 'bearish').length;
  const neutCount = articles.filter(a => a.sentiment === 'neutral').length;
  const total     = articles.length;
  const biasScore = total > 0 ? (bullCount - bearCount) / total : 0;
  const bias = biasScore > 0.15 ? 'bull' : biasScore < -0.15 ? 'bear' : 'neut';

  const signalLabel = bias === 'bull'
    ? '🟢 BULLISH BIAS — Look for Longs'
    : bias === 'bear'
    ? '🔴 BEARISH BIAS — Look for Shorts'
    : '⏳ NEUTRAL — Wait for Clarity';

  const signalAction = bias === 'bull'
    ? 'Wait for a pullback to a demand OB or swing low. Enter on a bullish candle close above structure. Target the nearest swing high.'
    : bias === 'bear'
    ? 'Wait for a rally to a supply OB or swing high. Enter on a bearish candle close below structure. Target the nearest swing low.'
    : 'News is mixed. Wait for a confirmed BOS in one direction before entering. Stay flat or reduce size.';

  return (
    <div className="news-panel">
      {/* Header */}
      <div className="news-head">
        <h3>📰 Gold News & Signals</h3>
        <button
          className={`news-refresh${spinning ? ' spin' : ''}`}
          onClick={() => fetchNews(true)}
          disabled={spinning || loading}
          title="Refresh"
        >
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/>
          </svg>
        </button>
      </div>

      {/* Signal Panel */}
      {!loading && articles.length > 0 && (
        <div className="news-signal">
          <div className="signal-row">
            <span className="signal-label">📊 News Bias ({total} articles)</span>
            <span className={`signal-badge ${bias}`}>{signalLabel.split('—')[0].trim()}</span>
          </div>
          <div className="signal-bars">
            <span className="signal-bar-item" style={{ color: 'var(--green)' }}>
              <span>▲</span>{bullCount} Bull
            </span>
            <span style={{ color: 'var(--txt-muted)', fontSize: 10 }}> · </span>
            <span className="signal-bar-item" style={{ color: 'var(--red)' }}>
              <span>▼</span>{bearCount} Bear
            </span>
            <span style={{ color: 'var(--txt-muted)', fontSize: 10 }}> · </span>
            <span className="signal-bar-item" style={{ color: 'var(--txt-muted)' }}>
              ◆{neutCount} Neut
            </span>
          </div>
          <div className={`signal-action ${bias}-action`}>
            💡 {signalAction}
          </div>
        </div>
      )}

      {/* Article List */}
      {loading ? (
        <div className="news-list">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="skel" style={{ height: 80, borderRadius: 7 }} />
          ))}
        </div>
      ) : error ? (
        <div className="news-empty">
          <div style={{ color: 'var(--red)', marginBottom: 8 }}>⚠️ {error}</div>
          <button onClick={() => fetchNews(true)} style={{ padding: '5px 12px', background: 'var(--gold)', color: '#000', border: 'none', borderRadius: 5, fontSize: 11, fontWeight: 700, cursor: 'pointer' }}>Retry</button>
        </div>
      ) : articles.length === 0 ? (
        <div className="news-empty">No gold news right now. Check again soon.</div>
      ) : (
        <div className="news-list">
          {articles.map((a, i) => {
            const entry = getEntrySignal(a.sentiment, i);
            const sentCls = a.sentiment === 'bullish' ? 'sent-bull' : a.sentiment === 'bearish' ? 'sent-bear' : 'sent-neut';
            const sentIcon = a.sentiment === 'bullish' ? '▲' : a.sentiment === 'bearish' ? '▼' : '◆';
            return (
              <a
                key={a.id}
                href={a.url}
                target="_blank"
                rel="noopener noreferrer"
                className="news-card"
              >
                <div className="nc-top">
                  <span className="nc-source">{a.source}</span>
                  <span className="nc-time">{timeAgo(a.publishedAt)}</span>
                </div>
                <div className="nc-title">{a.title}</div>
                {a.description && (
                  <div className="nc-desc">{a.description}</div>
                )}
                <div className="nc-bottom">
                  <span className={`nc-sentiment ${sentCls}`}>
                    {sentIcon} {a.sentiment}
                  </span>
                  {entry && (
                    <span className={`nc-entry ${entry.cls}`}>{entry.label}</span>
                  )}
                </div>
              </a>
            );
          })}
        </div>
      )}
    </div>
  );
}
