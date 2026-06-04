import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from '../api/client.js';
import { useAuth } from './AuthContext.jsx';

const WatchlistContext = createContext(null);

export function WatchlistProvider({ children }) {
  const { isAuthed } = useAuth();
  const [symbols, setSymbols] = useState([]);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    if (!isAuthed) {
      setSymbols([]);
      return;
    }
    setLoading(true);
    try {
      const { data } = await api.get('/watchlist');
      setSymbols(data?.data?.symbols || []);
    } catch {
      setSymbols([]);
    } finally {
      setLoading(false);
    }
  }, [isAuthed]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const add = useCallback(
    async (symbol) => {
      if (!isAuthed) return { ok: false, message: 'Login required' };
      const { data } = await api.post('/watchlist', { symbol });
      setSymbols(data?.data?.symbols || []);
      return { ok: true };
    },
    [isAuthed]
  );

  const remove = useCallback(
    async (symbol) => {
      if (!isAuthed) return;
      const enc = encodeURIComponent(symbol);
      const { data } = await api.delete(`/watchlist/${enc}`);
      setSymbols(data?.data?.symbols || []);
    },
    [isAuthed]
  );

  const value = useMemo(
    () => ({ symbols, loading, refresh, add, remove }),
    [symbols, loading, refresh, add, remove]
  );

  return <WatchlistContext.Provider value={value}>{children}</WatchlistContext.Provider>;
}

export function useWatchlist() {
  const ctx = useContext(WatchlistContext);
  if (!ctx) throw new Error('useWatchlist must be used within WatchlistProvider');
  return ctx;
}
