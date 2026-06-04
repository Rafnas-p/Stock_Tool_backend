export function RushDetector({ rush }) {
  if (!rush?.detected) return null;

  const isBullish = rush.direction === 'Bullish';
  const bgColor = isBullish ? 'from-emerald-600/20 to-emerald-900/10' : 'from-rose-600/20 to-rose-900/10';
  const borderColor = isBullish ? 'border-emerald-500/40' : 'border-rose-500/40';
  const textColor = isBullish ? 'text-emerald-400' : 'text-rose-400';
  const icon = isBullish ? '\u{1F680}' : '\u{1F6A8}'; // rocket or siren
  const pulseClass = isBullish ? 'animate-pulse-green' : 'animate-pulse-red';

  return (
    <div className={`rounded-2xl border ${borderColor} bg-gradient-to-r ${bgColor} p-4 ${pulseClass}`}>
      <div className="flex items-center gap-3">
        <span className="text-2xl">{icon}</span>
        <div className="flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className={`text-sm font-bold uppercase ${textColor}`}>
              {rush.type} Detected
            </h3>
            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${isBullish ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'}`}>
              {rush.confidence}% Confidence
            </span>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
            {rush.leader && (
              <span className="text-white">
                Leader: <span className={`font-bold ${textColor}`}>{rush.leader.name}</span>
                <span className="text-groww-muted ml-1">({rush.leader.changePct >= 0 ? '+' : ''}{rush.leader.changePct}%)</span>
              </span>
            )}
            <span className="text-groww-muted">
              Volume: <span className={`font-bold ${textColor}`}>+{rush.volumeSpikePct}%</span> above avg
            </span>
            <span className="text-groww-muted">
              Breadth: <span className="font-bold text-white">{rush.breadthExpansion}%</span> expansion
            </span>
          </div>
          {rush.followers?.length > 0 && (
            <p className="mt-1 text-[10px] text-groww-muted">
              Followers: {rush.followers.join(', ')}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
