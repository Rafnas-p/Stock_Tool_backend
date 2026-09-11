// Bounded in-memory cache with active expiration cleanup
const cache = new Map();
const MAX_ENTRIES = 200;

// Periodic cleanup of expired entries every 60 seconds
const sweeper = setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of cache.entries()) {
    if (now > entry.expiresAt) {
      cache.delete(key);
    }
  }
}, 60_000);

if (sweeper.unref) {
  sweeper.unref(); // Don't prevent Node process from exiting
}

export function getCache(key) {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    cache.delete(key);
    return null;
  }
  return entry.value;
}

export function setCache(key, value, ttlMs) {
  if (cache.size >= MAX_ENTRIES) {
    // Evict oldest entry (FIFO)
    const oldestKey = cache.keys().next().value;
    if (oldestKey) cache.delete(oldestKey);
  }
  cache.set(key, { value, expiresAt: Date.now() + ttlMs });
}

