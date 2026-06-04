import { useCallback, useEffect, useRef } from 'react';

/** IntersectionObserver-based infinite scroll for list containers. */
export function useInfiniteScroll({ hasMore, loading, onLoadMore, rootMargin = '200px' }) {
  const sentinelRef = useRef(null);

  const onLoadMoreRef = useRef(onLoadMore);
  onLoadMoreRef.current = onLoadMore;

  const load = useCallback(() => {
    if (!hasMore || loading) return;
    onLoadMoreRef.current?.();
  }, [hasMore, loading]);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) load();
      },
      { root: null, rootMargin, threshold: 0 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [load, rootMargin]);

  return sentinelRef;
}
