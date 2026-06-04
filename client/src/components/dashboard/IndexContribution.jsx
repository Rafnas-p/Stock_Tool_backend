import { useState } from 'react';

const TABS = ['NIFTY', 'BANKNIFTY'];

export function IndexContribution({ niftyContribution }) {
  const [tab, setTab] = useState('NIFTY');

  // For now we use niftyContribution for both; BANKNIFTY would need separate computation
  const data = niftyContribution || { positive: [], negative: [] };

  return (
    <div className="glass rounded-2xl p-4">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-xs font-bold uppercase tracking-widest text-groww-muted">
          Index Contribution
        </h3>
        <div className="flex gap-1">
          {TABS.map(t => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`rounded-lg px-2.5 py-1 text-[10px] font-bold transition ${tab === t ? 'bg-groww-accent2 text-white' : 'bg-white/5 text-groww-muted hover:text-white'}`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        {/* Positive */}
        <div>
          <h4 className="text-[10px] font-bold uppercase text-emerald-400 mb-2 flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
            Top Positive
          </h4>
          <div className="space-y-1">
            {data.positive.map(c => (
              <ContribRow key={c.symbol} item={c} positive />
            ))}
            {data.positive.length === 0 && (
              <p className="text-xs text-groww-muted py-2 text-center">No data</p>
            )}
          </div>
        </div>

        {/* Negative */}
        <div>
          <h4 className="text-[10px] font-bold uppercase text-rose-400 mb-2 flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-rose-400" />
            Top Negative
          </h4>
          <div className="space-y-1">
            {data.negative.map(c => (
              <ContribRow key={c.symbol} item={c} positive={false} />
            ))}
            {data.negative.length === 0 && (
              <p className="text-xs text-groww-muted py-2 text-center">No data</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function ContribRow({ item, positive }) {
  const barColor = positive ? 'bg-emerald-500/60' : 'bg-rose-500/60';
  const barWidth = Math.min(Math.abs(item.pointContribution) * 30, 100);
  return (
    <div className="flex items-center gap-2 rounded-lg bg-white/5 px-2.5 py-1.5">
      <div className="flex-1 min-w-0">
        <p className="text-xs font-medium text-white truncate">{item.name}</p>
        <p className="text-[9px] text-groww-muted">{item.symbol}</p>
      </div>
      <div className="w-16">
        <div className="h-1 rounded-full bg-white/5 overflow-hidden">
          <div className={`h-full rounded-full ${barColor}`} style={{ width: `${barWidth}%` }} />
        </div>
      </div>
      <span className={`text-xs font-bold tabular-nums ${positive ? 'text-emerald-400' : 'text-rose-400'}`}>
        {item.pointContribution > 0 ? '+' : ''}{item.pointContribution}
      </span>
    </div>
  );
}
