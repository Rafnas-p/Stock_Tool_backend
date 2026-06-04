import { memo, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api/client.js';
import { useDebounce } from '../hooks/useDebounce.js';

function SearchBarInner() {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const debounced = useDebounce(q, 280);
  const nav = useNavigate();
  const rootRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    if (!debounced.trim()) {
      setItems([]);
      return;
    }
    setLoading(true);
    (async () => {
      try {
        const { data } = await api.get('/stocks/search', { params: { q: debounced } });
        if (!cancelled) setItems(data?.data || []);
      } catch {
        if (!cancelled) setItems([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [debounced]);

  useEffect(() => {
    const onDoc = (e) => {
      if (!rootRef.current?.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  const onPick = (symbol) => {
    setOpen(false);
    setQ('');
    nav(`/stock/${encodeURIComponent(symbol)}`);
  };

  return (
    <div ref={rootRef} className="relative w-full max-w-xl">
      <div className="glass flex items-center gap-2 rounded-2xl px-3 py-2 transition hover:border-groww-accent2/40">
        <span className="text-groww-muted">⌕</span>
        <input
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          placeholder="Search stocks (e.g. RELIANCE, TCS, INFY)"
          className="w-full bg-transparent text-sm outline-none placeholder:text-slate-500"
          aria-autocomplete="list"
          aria-expanded={open}
        />
        {loading && <span className="text-xs text-groww-muted">…</span>}
      </div>
      {open && (items.length > 0 || (debounced && !loading)) && (
        <div className="glass absolute z-50 mt-2 max-h-80 w-full overflow-auto rounded-2xl py-2 shadow-glass scroll-thin">
          {items.length === 0 && debounced && !loading && (
            <p className="px-4 py-3 text-sm text-groww-muted">No matches</p>
          )}
          {items.map((it) => (
            <button
              key={it.symbol}
              type="button"
              className="flex w-full flex-col items-start gap-0.5 px-4 py-2.5 text-left text-sm transition hover:bg-white/5"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onPick(it.symbol)}
            >
              <span className="font-semibold text-white">{it.symbol}</span>
              <span className="text-xs text-groww-muted">{it.longname || it.shortname}</span>
            </button>
          ))}
          <div className="border-t border-groww-border px-4 py-2 text-[11px] text-groww-muted">
            Tip: use <Link className="text-groww-accent2 hover:underline" to="/stock/RELIANCE.NS">RELIANCE.NS</Link> for explicit NSE.
          </div>
        </div>
      )}
    </div>
  );
}

export const SearchBar = memo(SearchBarInner);
