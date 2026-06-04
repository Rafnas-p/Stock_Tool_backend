const biasColors = {
  bullish: { bg: 'bg-emerald-500/10', border: 'border-emerald-500/30', text: 'text-emerald-400', dot: 'bg-emerald-400' },
  bearish: { bg: 'bg-rose-500/10', border: 'border-rose-500/30', text: 'text-rose-400', dot: 'bg-rose-400' },
  neutral: { bg: 'bg-amber-500/10', border: 'border-amber-500/30', text: 'text-amber-400', dot: 'bg-amber-400' },
};

export default function ScenarioCard({ s }) {
  const c = biasColors[s.bias] || biasColors.neutral;
  const confW = `${s.confidence}%`;
  const probW = `${s.probability}%`;

  return (
    <div className={`rounded-xl border ${c.border} ${c.bg} p-3 transition hover:scale-[1.01]`}>
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className={`h-2 w-2 rounded-full ${c.dot}`} />
          <h4 className="text-sm font-semibold text-white leading-tight">{s.name}</h4>
        </div>
        <span className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase ${c.text} ${c.bg}`}>
          {s.bias}
        </span>
      </div>

      {s.report && (
        <p className="mt-1.5 text-[11px] leading-relaxed text-groww-muted">{s.report}</p>
      )}

      {s.signals?.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {s.signals.slice(0, 4).map((sig, i) => (
            <span key={i} className="rounded bg-white/5 px-1.5 py-0.5 text-[10px] text-groww-muted">
              {sig}
            </span>
          ))}
        </div>
      )}

      <div className="mt-2.5 space-y-1.5">
        <div>
          <div className="flex items-center justify-between text-[10px]">
            <span className="text-groww-muted">Confidence</span>
            <span className="font-semibold text-white">{s.confidence}%</span>
          </div>
          <div className="mt-0.5 h-1 overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-blue-500 transition-all" style={{ width: confW }} />
          </div>
        </div>
        <div>
          <div className="flex items-center justify-between text-[10px]">
            <span className="text-groww-muted">Probability</span>
            <span className="font-semibold text-white">{s.probability}%</span>
          </div>
          <div className="mt-0.5 h-1 overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full bg-gradient-to-r from-violet-500 to-purple-500 transition-all" style={{ width: probW }} />
          </div>
        </div>
      </div>

      <div className="mt-2 flex items-center justify-between text-[10px] text-groww-muted">
        <span>Weight: {s.weight?.toFixed(1)}</span>
        <span className="rounded bg-white/5 px-1 py-0.5">{s.groupName}</span>
      </div>
    </div>
  );
}
