import { memo } from 'react';
import { Link } from 'react-router-dom';
import { useWatchlist } from '../context/WatchlistContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { Skeleton } from './Skeleton.jsx';

function SidebarWatchlistInner() {
  const { isAuthed } = useAuth();
  const { symbols, loading, remove } = useWatchlist();

  return (
    <aside className="glass hidden w-72 shrink-0 flex-col rounded-2xl p-4 lg:flex">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-white">Watchlist</h2>
        {loading && <Skeleton className="h-4 w-10" />}
      </div>
      {!isAuthed && (
        <p className="text-xs leading-relaxed text-groww-muted">
          Log in to save your watchlist to the cloud (MongoDB).
        </p>
      )}
      {isAuthed && symbols.length === 0 && !loading && (
        <p className="text-xs text-groww-muted">Add stocks from a quote page.</p>
      )}
      <ul className="mt-2 flex max-h-[calc(100vh-220px)] flex-col gap-1 overflow-auto scroll-thin pr-1">
        {symbols.map((s) => (
          <li
            key={s}
            className="group flex items-center justify-between rounded-xl px-2 py-2 transition hover:bg-white/5"
          >
            <Link to={`/stock/${encodeURIComponent(s)}`} className="text-sm font-medium text-white">
              {s}
            </Link>
            <button
              type="button"
              className="opacity-0 transition group-hover:opacity-100 text-xs text-groww-danger hover:underline"
              onClick={() => remove(s)}
            >
              Remove
            </button>
          </li>
        ))}
      </ul>
    </aside>
  );
}

export const SidebarWatchlist = memo(SidebarWatchlistInner);
