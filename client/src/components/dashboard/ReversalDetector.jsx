export function ReversalDetector({ reversal }) {
  if (!reversal?.detected) {
    return (
      <div className="glass rounded-2xl p-4">
        <h3 className="text-xs font-bold uppercase tracking-widest text-groww-muted mb-3">
          BankNifty Reversal
        </h3>
        <p className="text-sm text-groww-muted text-center py-6">
          No reversal patterns detected currently
        </p>
      </div>
    );
  }

  const isBullish = reversal.direction === 'Bullish';
  const borderColor = isBullish ? 'border-emerald-500/30' : 'border-rose-500/30';
  const bgColor = isBullish ? 'bg-emerald-500/5' : 'bg-rose-500/5';
  const textColor = isBullish ? 'text-emerald-400' : 'text-rose-400';
  const pulseClass = reversal.confidence >= 80 ? (isBullish ? 'animate-pulse-green' : 'animate-pulse-red') : '';

  return (
    <div className={`glass rounded-2xl p-4 border ${borderColor} ${bgColor} ${pulseClass}`}>
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-xs font-bold uppercase tracking-widest text-groww-muted">
          BankNifty Reversal
        </h3>
        {reversal.confidence >= 80 && (
          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full animate-pulse ${isBullish ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'}`}>
            HIGH CONFIDENCE
          </span>
        )}
      </div>

      {/* Pattern name */}
      <div className="text-center mb-3">
        <p className={`text-lg font-bold ${textColor}`}>
          {isBullish ? 'Bullish' : 'Bearish'} Reversal Detected
        </p>
        <p className="text-sm font-semibold text-white mt-1">{reversal.pattern}</p>
        <p className="text-xs text-groww-muted mt-1">
          Confidence: <span className={`font-bold ${textColor}`}>{reversal.confidence}%</span>
        </p>
      </div>

      {/* Timeline */}
      {reversal.timeline?.length > 0 && (
        <div className="flex items-center gap-1 mb-3 overflow-x-auto">
          {reversal.timeline.map((t, i) => (
            <div key={i} className="flex-shrink-0 text-center px-2 py-1 rounded-lg bg-white/5 min-w-[60px]">
              <p className="text-[9px] text-groww-muted">{t.time}</p>
              <p className={`text-[11px] font-bold ${t.changePct >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                {t.changePct >= 0 ? '+' : ''}{t.changePct}%
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Leaders */}
      {reversal.leaders?.length > 0 && (
        <div>
          <p className="text-[10px] font-bold uppercase text-groww-muted mb-1">Leaders</p>
          <div className="flex flex-wrap gap-1">
            {reversal.leaders.map(l => (
              <span key={l.symbol} className={`rounded-lg bg-white/5 px-2 py-1 text-[10px] font-semibold ${textColor}`}>
                {l.name} ({l.changePct >= 0 ? '+' : ''}{l.changePct}%)
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
