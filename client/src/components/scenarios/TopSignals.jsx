const biasBg = {
  bullish: 'bg-emerald-500/10 border-emerald-500/20',
  bearish: 'bg-rose-500/10 border-rose-500/20',
  neutral: 'bg-amber-500/10 border-amber-500/20',
};
const biasText = {
  bullish: 'text-emerald-400',
  bearish: 'text-rose-400',
  neutral: 'text-amber-400',
};

export default function TopSignals({ signals }) {
  if (!signals?.length) return null;

  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
      <h3 className="mb-3 text-sm font-semibold text-white">Top {signals.length} Signals</h3>
      <div className="space-y-2">
        {signals.map((s, i) => (
          <div
            key={s.id}
            className={`flex items-center gap-3 rounded-xl border p-2.5 transition hover:bg-white/5 ${biasBg[s.bias] || 'border-white/10 bg-white/[0.02]'}`}
          >
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/10 text-[10px] font-bold text-white">
              {i + 1}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-white">{s.name}</p>
              <p className="truncate text-[10px] text-groww-muted">{s.report}</p>
            </div>
            <div className="shrink-0 text-right">
              <p className={`text-sm font-bold tabular-nums ${biasText[s.bias] || 'text-white'}`}>
                {s.confidence}%
              </p>
              <p className="text-[9px] text-groww-muted">prob {s.probability}%</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
