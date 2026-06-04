export function MarketBreadthPanel({ breadth }) {
  if (!breadth) return null;
  const { advances, declines, unchanged, ratio, newHighs, newLows, interpretation } = breadth;
  const total = advances + declines + unchanged;
  const advPct = total > 0 ? (advances / total) * 100 : 50;
  const decPct = total > 0 ? (declines / total) * 100 : 50;

  const colorMap = {
    'Strong Bullish': 'text-groww-accent bg-emerald-500/15',
    'Bullish': 'text-emerald-400 bg-emerald-500/10',
    'Neutral': 'text-yellow-400 bg-yellow-500/10',
    'Bearish': 'text-rose-400 bg-rose-500/10',
    'Strong Bearish': 'text-groww-danger bg-rose-500/15',
  };
  const chipClass = colorMap[interpretation] || 'text-groww-muted bg-white/5';

  return (
    <div className="glass rounded-2xl p-4">
      <h3 className="text-xs font-bold uppercase tracking-widest text-groww-muted mb-3">
        Market Breadth
      </h3>

      {/* Advance/Decline bar */}
      <div className="relative h-6 w-full overflow-hidden rounded-full bg-white/5 mb-3">
        <div
          className="absolute left-0 top-0 h-full bg-gradient-to-r from-emerald-600 to-emerald-400 transition-all duration-700"
          style={{ width: `${advPct}%` }}
        />
        <div
          className="absolute right-0 top-0 h-full bg-gradient-to-l from-rose-600 to-rose-400 transition-all duration-700"
          style={{ width: `${decPct}%` }}
        />
        <div className="absolute inset-0 flex items-center justify-between px-3 text-[10px] font-bold">
          <span className="text-white">{advances} Adv</span>
          <span className="text-white">{declines} Dec</span>
        </div>
      </div>

      {/* Stats grid */}
      <div className="grid grid-cols-2 gap-2 text-center">
        <div className="rounded-lg bg-white/5 px-3 py-2">
          <p className="text-[10px] uppercase text-groww-muted">A/D Ratio</p>
          <p className="text-lg font-bold text-white">{ratio}</p>
        </div>
        <div className="rounded-lg bg-white/5 px-3 py-2">
          <p className="text-[10px] uppercase text-groww-muted">Unchanged</p>
          <p className="text-lg font-bold text-white">{unchanged}</p>
        </div>
        <div className="rounded-lg bg-emerald-500/10 px-3 py-2">
          <p className="text-[10px] uppercase text-emerald-400">New Highs</p>
          <p className="text-lg font-bold text-emerald-400">{newHighs}</p>
        </div>
        <div className="rounded-lg bg-rose-500/10 px-3 py-2">
          <p className="text-[10px] uppercase text-rose-400">New Lows</p>
          <p className="text-lg font-bold text-rose-400">{newLows}</p>
        </div>
      </div>

      {/* Interpretation */}
      <div className="mt-3 text-center">
        <span className={`inline-block rounded-full px-3 py-1 text-xs font-bold ${chipClass}`}>
          {interpretation}
        </span>
      </div>
    </div>
  );
}
