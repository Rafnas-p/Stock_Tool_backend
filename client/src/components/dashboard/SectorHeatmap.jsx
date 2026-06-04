export function SectorHeatmap({ sectorData }) {
  if (!sectorData?.sectors?.length) return null;
  const { sectors, rotations } = sectorData;

  function heatColor(pct) {
    if (pct >= 1.5) return 'bg-emerald-600/40 border-emerald-500/40';
    if (pct >= 0.8) return 'bg-emerald-600/25 border-emerald-500/25';
    if (pct >= 0.3) return 'bg-emerald-600/15 border-emerald-500/15';
    if (pct >= -0.3) return 'bg-white/5 border-white/5';
    if (pct >= -0.8) return 'bg-rose-600/15 border-rose-500/15';
    if (pct >= -1.5) return 'bg-rose-600/25 border-rose-500/25';
    return 'bg-rose-600/40 border-rose-500/40';
  }

  function textColor(pct) {
    if (pct > 0) return 'text-emerald-400';
    if (pct < 0) return 'text-rose-400';
    return 'text-groww-muted';
  }

  return (
    <div className="glass rounded-2xl p-4">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-xs font-bold uppercase tracking-widest text-groww-muted">
          Sector Rotation
        </h3>
        {rotations?.length > 0 && (
          <span className="text-[10px] font-bold text-cyan-400 bg-cyan-400/10 px-2 py-0.5 rounded-full animate-pulse">
            Rotation Active
          </span>
        )}
      </div>

      {/* Sector grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
        {sectors.map((sector, idx) => (
          <div
            key={sector.name}
            className={`rounded-xl border p-3 transition-all duration-500 ${heatColor(sector.avgChange)}`}
          >
            <div className="flex items-center justify-between mb-1">
              <span className="text-[10px] font-bold text-white uppercase tracking-wide">
                {sector.name}
              </span>
              {idx === 0 && (
                <span className="text-[8px] bg-emerald-500/20 text-emerald-400 px-1 rounded">TOP</span>
              )}
            </div>
            <p className={`text-lg font-bold ${textColor(sector.avgChange)}`}>
              {sector.avgChange >= 0 ? '+' : ''}{sector.avgChange}%
            </p>
            <div className="mt-1 flex items-center gap-1">
              <div className="h-1 flex-1 rounded-full bg-white/5 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${sector.volumeStrength >= 1.2 ? 'bg-cyan-400' : sector.volumeStrength >= 0.8 ? 'bg-white/30' : 'bg-white/10'}`}
                  style={{ width: `${Math.min(sector.volumeStrength * 50, 100)}%` }}
                />
              </div>
              <span className="text-[9px] text-groww-muted">{sector.volumeStrength}x</span>
            </div>
            <p className="mt-0.5 text-[9px] text-groww-muted">
              Momentum: <span className={textColor(sector.momentumScore)}>{sector.momentumScore}</span>
            </p>
          </div>
        ))}
      </div>

      {/* Rotation alerts */}
      {rotations?.length > 0 && (
        <div className="mt-3 space-y-1">
          {rotations.slice(0, 3).map((r, i) => (
            <div key={i} className="flex items-center gap-2 rounded-lg bg-cyan-500/10 px-3 py-2 text-xs">
              <span className="text-cyan-400 font-bold">MONEY FLOW</span>
              <span className="text-rose-400">{r.from}</span>
              <span className="text-groww-muted">&rarr;</span>
              <span className="text-emerald-400">{r.to}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
