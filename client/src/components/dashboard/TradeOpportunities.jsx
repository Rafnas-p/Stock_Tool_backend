import { useState } from 'react';

const TABS = [
  { key: 'longs', label: 'Long' },
  { key: 'shorts', label: 'Short' },
  { key: 'momentum', label: 'Momentum' },
  { key: 'breakouts', label: 'Breakout' },
  { key: 'breakdowns', label: 'Breakdown' },
];

export function TradeOpportunities({ opportunities }) {
  const [activeTab, setActiveTab] = useState('longs');

  if (!opportunities) return null;

  const items = opportunities[activeTab] || [];

  return (
    <div className="glass rounded-2xl p-4">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-xs font-bold uppercase tracking-widest text-groww-muted">
          Trade Opportunities
        </h3>
        <div className="flex gap-1 overflow-x-auto">
          {TABS.map(t => (
            <button
              key={t.key}
              onClick={() => setActiveTab(t.key)}
              className={`rounded-lg px-2.5 py-1 text-[10px] font-bold transition whitespace-nowrap ${
                activeTab === t.key
                  ? 'bg-groww-accent2 text-white'
                  : 'bg-white/5 text-groww-muted hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {items.length === 0 ? (
        <p className="text-sm text-groww-muted text-center py-6">No opportunities detected</p>
      ) : (
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item, i) => (
            <OppCard key={item.symbol || i} item={item} />
          ))}
        </div>
      )}
    </div>
  );
}

function OppCard({ item }) {
  const isBullish = item.type?.toLowerCase().includes('long') || item.type?.toLowerCase().includes('bullish') || item.type?.toLowerCase().includes('breakout');
  const borderColor = isBullish ? 'border-emerald-500/20' : 'border-rose-500/20';
  const confColor = item.confidence >= 80 ? 'text-emerald-400 bg-emerald-500/15' : item.confidence >= 65 ? 'text-yellow-400 bg-yellow-500/15' : 'text-groww-muted bg-white/5';

  return (
    <div className={`rounded-xl border ${borderColor} bg-white/5 p-3`}>
      <div className="flex items-center justify-between mb-2">
        <div>
          <p className="text-sm font-bold text-white">{item.name}</p>
          <p className="text-[9px] text-groww-muted uppercase">{item.symbol}</p>
        </div>
        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${confColor}`}>
          {item.confidence}%
        </span>
      </div>

      <div className="space-y-1">
        {item.entry != null && (
          <div className="flex justify-between text-[11px]">
            <span className="text-groww-muted">Entry</span>
            <span className="font-semibold text-white">{item.entry}</span>
          </div>
        )}
        {item.stopLoss != null && (
          <div className="flex justify-between text-[11px]">
            <span className="text-groww-muted">SL</span>
            <span className="font-semibold text-rose-400">{item.stopLoss}</span>
          </div>
        )}
        {item.target != null && (
          <div className="flex justify-between text-[11px]">
            <span className="text-groww-muted">Target</span>
            <span className="font-semibold text-emerald-400">{item.target}</span>
          </div>
        )}
        {item.riskReward && (
          <div className="flex justify-between text-[11px]">
            <span className="text-groww-muted">R:R</span>
            <span className="font-semibold text-cyan-400">{item.riskReward}</span>
          </div>
        )}
        {item.changePct != null && (
          <div className="flex justify-between text-[11px]">
            <span className="text-groww-muted">Change</span>
            <span className={`font-semibold ${item.changePct >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
              {item.changePct >= 0 ? '+' : ''}{item.changePct}%
            </span>
          </div>
        )}
      </div>

      <div className="mt-2">
        <span className={`text-[9px] font-bold uppercase ${isBullish ? 'text-emerald-400' : 'text-rose-400'}`}>
          {item.type}
        </span>
      </div>
    </div>
  );
}
