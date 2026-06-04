export default function ScoreSummary({ bullScore, bearScore, riskScore, verdict }) {
  const vColor =
    verdict === 'Bullish' ? 'text-emerald-400' :
    verdict === 'Bearish' ? 'text-rose-400' :
    'text-amber-400';

  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-semibold text-white">Composite Scores</h3>
        <span className={`rounded-lg px-2.5 py-1 text-xs font-bold uppercase ${vColor} bg-white/5`}>
          {verdict || 'Neutral'}
        </span>
      </div>

      <div className="space-y-3">
        <ScoreBar label="Bull Score" value={bullScore} color="from-emerald-500 to-green-400" />
        <ScoreBar label="Bear Score" value={bearScore} color="from-rose-500 to-red-400" />
        <ScoreBar label="Risk Score" value={riskScore} color="from-amber-500 to-orange-400" />
      </div>

      <div className="mt-3 flex items-center gap-4 text-[10px] text-groww-muted">
        <span className="flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> Bullish signals</span>
        <span className="flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-rose-400" /> Bearish signals</span>
        <span className="flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-amber-400" /> Risk level</span>
      </div>
    </div>
  );
}

function ScoreBar({ label, value, color }) {
  const v = Math.round(value ?? 50);
  return (
    <div>
      <div className="flex items-center justify-between text-[11px]">
        <span className="text-groww-muted">{label}</span>
        <span className="font-bold tabular-nums text-white">{v}</span>
      </div>
      <div className="mt-0.5 h-2 overflow-hidden rounded-full bg-white/10">
        <div
          className={`h-full rounded-full bg-gradient-to-r ${color} transition-all duration-700`}
          style={{ width: `${v}%` }}
        />
      </div>
    </div>
  );
}
