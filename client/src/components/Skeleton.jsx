export function Skeleton({ className = '' }) {
  return (
    <div
      className={`animate-pulse rounded-lg bg-slate-700/40 ${className}`}
      aria-hidden
    />
  );
}
