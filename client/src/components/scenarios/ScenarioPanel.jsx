import { useMemo, useState } from 'react';
import ScenarioCard from './ScenarioCard.jsx';
import ScoreSummary from './ScoreSummary.jsx';
import ClusterView from './ClusterView.jsx';
import TopSignals from './TopSignals.jsx';

const GROUPS = [
  { id: 'overview', label: 'Overview', icon: '🎯' },
  { id: 'A', label: 'Volume-Price', icon: '📊' },
  { id: 'B', label: 'Liquidity Traps', icon: '🪤' },
  { id: 'C', label: 'Reversals', icon: '🔄' },
  { id: 'D', label: 'Trend/Range', icon: '📈' },
  { id: 'E', label: 'Market Context', icon: '🌐' },
  { id: 'F', label: 'Breadth', icon: '📶' },
  { id: 'G', label: 'Volume Anomalies', icon: '🔊' },
  { id: 'H', label: 'Swing Patterns', icon: '〰️' },
  { id: 'I', label: 'Derivatives Proxy', icon: '🎲' },
  { id: 'J', label: 'Order Flow', icon: '🧊' },
  { id: 'K', label: 'Time-Based', icon: '⏱️' },
  { id: 'L', label: 'AI Forecasts', icon: '🤖' },
  { id: 'M', label: 'Risk Alerts', icon: '⚠️' },
];

export default function ScenarioPanel({ data, loading }) {
  const [tab, setTab] = useState('overview');

  const grouped = useMemo(() => {
    if (!data?.scenarios) return {};
    const map = {};
    for (const s of data.scenarios) {
      if (!map[s.group]) map[s.group] = [];
      map[s.group].push(s);
    }
    return map;
  }, [data]);

  const groupCounts = useMemo(() => {
    const c = {};
    for (const g of GROUPS) {
      c[g.id] = grouped[g.id]?.length || 0;
    }
    return c;
  }, [grouped]);

  if (loading) {
    return (
      <div className="glass rounded-2xl p-6">
        <div className="flex items-center gap-3">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-groww-accent border-t-transparent" />
          <p className="text-sm text-groww-muted">Running 105 scenario rules…</p>
        </div>
      </div>
    );
  }

  if (!data || data.error) {
    return (
      <div className="glass rounded-2xl p-4">
        <p className="text-sm text-groww-muted">{data?.error || 'Scenario data unavailable'}</p>
      </div>
    );
  }

  const ctx = data.context || {};

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="glass rounded-2xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-white">Scenario Detection Engine</h2>
            <p className="text-xs text-groww-muted">
              {data.detectedCount} of {data.totalRules} rules triggered
              {ctx.changePct != null && (
                <span className={ctx.changePct >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                  {' · '}
                  {ctx.changePct >= 0 ? '+' : ''}{ctx.changePct}%
                </span>
              )}
              {ctx.rsi != null && <span> · RSI {ctx.rsi}</span>}
              {ctx.volZ != null && <span> · Vol Z: {ctx.volZ}</span>}
            </p>
          </div>
          <div className="text-right">
            <p className="text-[10px] text-groww-muted">Updated</p>
            <p className="text-[11px] font-medium text-white">
              {data.updatedAt ? new Date(data.updatedAt).toLocaleTimeString() : '—'}
            </p>
          </div>
        </div>
      </div>

      {/* Score + Cluster row */}
      <div className="grid gap-4 lg:grid-cols-2">
        <ScoreSummary
          bullScore={data.bullScore}
          bearScore={data.bearScore}
          riskScore={data.riskScore}
          verdict={data.verdict}
        />
        <ClusterView clusters={data.clusters} />
      </div>

      {/* Tab strip */}
      <div className="flex gap-1 overflow-x-auto pb-1 scroll-thin">
        {GROUPS.map((g) => {
          const active = tab === g.id;
          const count = g.id === 'overview' ? data.detectedCount : groupCounts[g.id];
          return (
            <button
              key={g.id}
              type="button"
              onClick={() => setTab(g.id)}
              className={`flex shrink-0 items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-semibold transition ${
                active
                  ? 'bg-groww-accent2 text-white'
                  : 'bg-white/5 text-groww-muted hover:bg-white/10 hover:text-white'
              }`}
            >
              <span>{g.icon}</span>
              <span>{g.label}</span>
              {count > 0 && (
                <span className={`rounded-full px-1.5 py-0 text-[9px] font-bold ${
                  active ? 'bg-white/20 text-white' : 'bg-white/10 text-groww-muted'
                }`}>
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Tab content */}
      {tab === 'overview' ? (
        <OverviewTab data={data} grouped={grouped} onJump={setTab} />
      ) : (
        <GroupTab groupId={tab} scenarios={grouped[tab] || []} />
      )}
    </div>
  );
}

function OverviewTab({ data, grouped, onJump }) {
  return (
    <div className="space-y-4">
      {/* Top signals */}
      <TopSignals signals={data.topSignals} />

      {/* Quick group summary grid */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
        {GROUPS.filter(g => g.id !== 'overview').map((g) => {
          const items = grouped[g.id] || [];
          const hasSignals = items.length > 0;
          return (
            <button
              key={g.id}
              type="button"
              onClick={() => onJump(g.id)}
              className={`rounded-xl border p-3 text-left transition hover:scale-[1.02] ${
                hasSignals
                  ? 'border-groww-accent/20 bg-groww-accent/5'
                  : 'border-white/5 bg-white/[0.02]'
              }`}
            >
              <div className="flex items-center gap-2">
                <span>{g.icon}</span>
                <span className="text-xs font-semibold text-white">{g.label}</span>
              </div>
              <p className="mt-1 text-[11px] text-groww-muted">
                {hasSignals ? `${items.length} signal${items.length > 1 ? 's' : ''}` : 'No signals'}
              </p>
              {hasSignals && (
                <div className="mt-1.5 flex gap-1">
                  {items.slice(0, 2).map((s) => (
                    <span
                      key={s.id}
                      className={`h-1 flex-1 rounded-full ${
                        s.bias === 'bullish' ? 'bg-emerald-400' :
                        s.bias === 'bearish' ? 'bg-rose-400' : 'bg-amber-400'
                      }`}
                    />
                  ))}
                </div>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function GroupTab({ groupId, scenarios }) {
  const groupInfo = GROUPS.find(g => g.id === groupId);

  if (!scenarios.length) {
    return (
      <div className="glass rounded-2xl p-6 text-center">
        <span className="text-3xl">{groupInfo?.icon}</span>
        <p className="mt-2 text-sm text-groww-muted">
          No {groupInfo?.label} scenarios detected right now
        </p>
        <p className="mt-1 text-[11px] text-groww-muted/60">
          Rules are evaluated in real-time. Check back during active trading.
        </p>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-3 flex items-center gap-2">
        <span className="text-lg">{groupInfo?.icon}</span>
        <h3 className="text-sm font-semibold text-white">{groupInfo?.label}</h3>
        <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-bold text-groww-muted">
          {scenarios.length}
        </span>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {scenarios.map((s) => (
          <ScenarioCard key={s.id} s={s} />
        ))}
      </div>
    </div>
  );
}
