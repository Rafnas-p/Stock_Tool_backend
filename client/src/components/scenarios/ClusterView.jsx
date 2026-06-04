const clusterColors = {
  Bullish: { bg: 'bg-emerald-500/15', text: 'text-emerald-400', ring: 'ring-emerald-500/30' },
  Bearish: { bg: 'bg-rose-500/15', text: 'text-rose-400', ring: 'ring-rose-500/30' },
  Trap: { bg: 'bg-amber-500/15', text: 'text-amber-400', ring: 'ring-amber-500/30' },
  Reversal: { bg: 'bg-violet-500/15', text: 'text-violet-400', ring: 'ring-violet-500/30' },
  Momentum: { bg: 'bg-cyan-500/15', text: 'text-cyan-400', ring: 'ring-cyan-500/30' },
};

export default function ClusterView({ clusters }) {
  if (!clusters?.length) return null;

  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
      <h3 className="mb-3 text-sm font-semibold text-white">Signal Clusters</h3>
      <div className="flex flex-wrap gap-3">
        {clusters.map((cl) => {
          const c = clusterColors[cl.cluster] || clusterColors.Bullish;
          const size = Math.max(60, Math.min(120, cl.count * 25 + 40));
          return (
            <div
              key={cl.cluster}
              className={`relative flex flex-col items-center justify-center rounded-full ring-1 ${c.ring} ${c.bg} transition hover:scale-105`}
              style={{ width: size, height: size }}
            >
              <span className={`text-lg font-bold ${c.text}`}>{cl.count}</span>
              <span className={`text-[10px] font-semibold ${c.text}`}>{cl.cluster}</span>
              <span className="text-[9px] text-groww-muted">avg {Math.round(cl.avgConfidence)}%</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
