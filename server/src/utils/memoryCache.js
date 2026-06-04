/** Simple in-memory TTL cache for hot paths (search, dashboard). */
const store = new Map();

export function getCache(key) {
  const row = store.get(key);
  if (!row) return null;
  if (Date.now() > row.exp) {
    store.delete(key);
    return null;
  }
  return row.val;
}

export function setCache(key, val, ttlMs) {
  store.set(key, { val, exp: Date.now() + ttlMs });
}
