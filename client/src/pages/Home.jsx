import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client.js';
import { Skeleton } from '../components/Skeleton.jsx';
import { MarketStrengthGauge } from '../components/dashboard/MarketStrengthGauge.jsx';
import { MarketBreadthPanel } from '../components/dashboard/MarketBreadthPanel.jsx';
import { SectorHeatmap } from '../components/dashboard/SectorHeatmap.jsx';
import { IndexContribution } from '../components/dashboard/IndexContribution.jsx';
import { ReversalDetector } from '../components/dashboard/ReversalDetector.jsx';
import { RushDetector } from '../components/dashboard/RushDetector.jsx';
import { NotificationBell } from '../components/dashboard/NotificationBell.jsx';
import { AiInsightPanel } from '../components/dashboard/AiInsightPanel.jsx';
import { MarketRegime } from '../components/dashboard/MarketRegime.jsx';
import { TradeOpportunities } from '../components/dashboard/TradeOpportunities.jsx';
import { useDashboardSocket } from '../hooks/useDashboardSocket.js';

function pctClass(v) {
  if (v == null) return 'text-groww-muted';
  return v >= 0 ? 'text-groww-accent' : 'text-groww-danger';
}

const MoverRow = memo(function MoverRow({ row }) {
  const sym = row.symbol;
  const pct = row.regularMarketChangePercent;
  return (
    <Link
      to={`/stock/${encodeURIComponent(sym)}`}
      className="flex items-center justify-between rounded-xl px-3 py-2.5 transition hover:bg-white/5"
    >
      <div className="flex flex-col">
        <span className="font-medium text-white text-sm">{row.shortName || sym}</span>
        <span className="text-[10px] text-groww-muted uppercase tracking-tighter">
          NSE/BSE &bull; {sym}
        </span>
      </div>
      <span className={`text-sm font-semibold ${pctClass(pct)}`}>
        {pct != null ? `${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%` : '\u2014'}
      </span>
    </Link>
  );
});

function IndexCard({ ix }) {
  const isBull = (ix.changePercent ?? 0) >= 0;
  const glowBorder = isBull ? 'border-emerald-500/20 shadow-[0_0_12px_rgba(0,211,149,0.08)]' : 'border-rose-500/20 shadow-[0_0_12px_rgba(255,90,95,0.08)]';
  const arrow = isBull ? '\u25B2' : '\u25BC';

  return (
    <div className={`rounded-2xl border ${glowBorder} bg-groww-card/80 backdrop-blur-xl p-4 transition-all duration-300`}>
      <p className="text-[10px] font-bold text-groww-muted uppercase tracking-widest">{ix.label}</p>
      <p className="text-xl font-bold text-white mt-1 tabular-nums">
        {ix.price != null ? ix.price.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '\u2014'}
      </p>
      {/* Point change + % change - large typography */}
      <div className="mt-1.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <span className={`text-base font-bold tabular-nums ${pctClass(ix.pointChange)}`}>
          {ix.pointChange != null
            ? `${arrow} ${ix.pointChange >= 0 ? '+' : ''}${ix.pointChange.toFixed(2)}`
            : ''}
        </span>
        <span className={`text-sm font-bold ${pctClass(ix.changePercent)}`}>
          {ix.changePercent != null
            ? `(${ix.changePercent >= 0 ? '+' : ''}${ix.changePercent.toFixed(2)}%)`
            : ''}
        </span>
      </div>
      {/* OHLC details */}
      <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-0.5 text-[10px]">
        {ix.dayHigh != null && (
          <div className="flex justify-between">
            <span className="text-groww-muted">H:</span>
            <span className="font-semibold text-white tabular-nums">{ix.dayHigh.toLocaleString(undefined, { maximumFractionDigits: 2 })}</span>
          </div>
        )}
        {ix.dayLow != null && (
          <div className="flex justify-between">
            <span className="text-groww-muted">L:</span>
            <span className="font-semibold text-white tabular-nums">{ix.dayLow.toLocaleString(undefined, { maximumFractionDigits: 2 })}</span>
          </div>
        )}
        {ix.open != null && (
          <div className="flex justify-between">
            <span className="text-groww-muted">O:</span>
            <span className="font-semibold text-white tabular-nums">{ix.open.toLocaleString(undefined, { maximumFractionDigits: 2 })}</span>
          </div>
        )}
        {ix.previousClose != null && (
          <div className="flex justify-between">
            <span className="text-groww-muted">PC:</span>
            <span className="font-semibold text-white tabular-nums">{ix.previousClose.toLocaleString(undefined, { maximumFractionDigits: 2 })}</span>
          </div>
        )}
      </div>
    </div>
  );
}

export default function Home() {
  const [data, setData] = useState(null);
  const [intelligence, setIntelligence] = useState(null);
  const [err, setErr] = useState('');
  const [alerts, setAlerts] = useState([]);
  const alertsRef = useRef([]);

  // Fetch initial data
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [dashRes, intRes] = await Promise.all([
          api.get('/dashboard'),
          api.get('/intelligence'),
        ]);
        if (!cancelled) {
          setData(dashRes.data?.data);
          setIntelligence(intRes.data?.data);
        }
      } catch (e) {
        if (!cancelled) setErr(e?.response?.data?.message || e.message || 'Failed to load');
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // WebSocket updates
  const onWsUpdate = useCallback((intel) => {
    setIntelligence(prev => prev ? { ...prev, ...intel } : intel);

    // Generate alerts from WS data
    const newAlerts = [];
    if (intel.rush?.detected) {
      newAlerts.push({ type: intel.rush.type, text: `${intel.rush.type} on market! ${intel.rush.leader?.name || ''} leading. Volume +${intel.rush.volumeSpikePct}%`, time: new Date().toLocaleTimeString() });
    }
    if (intel.reversal?.detected) {
      newAlerts.push({ type: `${intel.reversal.direction} Reversal`, text: `${intel.reversal.pattern} on BankNifty (${intel.reversal.confidence}% confidence)`, time: new Date().toLocaleTimeString() });
    }
    if (intel.sectors?.rotations?.length) {
      intel.sectors.rotations.slice(0, 1).forEach(r => {
        newAlerts.push({ type: 'Sector Rotation', text: `Money flow: ${r.from} \u2192 ${r.to}`, time: new Date().toLocaleTimeString() });
      });
    }
    if (newAlerts.length) {
      alertsRef.current = [...newAlerts, ...alertsRef.current].slice(0, 50);
      setAlerts([...alertsRef.current]);
    }
  }, []);

  useDashboardSocket(onWsUpdate);

  if (err) {
    return (
      <div className="glass rounded-2xl p-6 text-sm text-groww-danger">
        {err}. Is the API running?
      </div>
    );
  }

  if (!data) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-36 w-full" />
        <Skeleton className="h-48 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  const {
    indices = [],
    indian = { gainers: [], losers: [] },
    trending = [],
  } = data;

  const intel = intelligence || {};

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Market Intelligence</h1>
          <p className="mt-1 text-sm text-groww-muted">
            Real-time NSE/BSE institutional-grade intelligence platform
          </p>
        </div>
        <NotificationBell alerts={alerts} />
      </div>

      {/* Phase 1: Enhanced Index Cards */}
      <section className="grid gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {indices.map((ix) => (
          <IndexCard key={ix.symbol} ix={ix} />
        ))}
      </section>

      {/* Phase 7: Rush Detector Alert Banner */}
      {intel.rush?.detected && (
        <RushDetector rush={intel.rush} />
      )}

      {/* Phase 2 + Phase 10: Market Strength + Market Regime */}
      <section className="grid gap-4 lg:grid-cols-2">
        <MarketStrengthGauge score={intel.strength?.score} label={intel.strength?.label} />
        <MarketRegime regime={intel.regime} />
      </section>

      {/* Phase 3 + Phase 4: Breadth + Sector Heatmap */}
      <section className="grid gap-4 lg:grid-cols-2">
        <MarketBreadthPanel breadth={intel.breadth} />
        <SectorHeatmap sectorData={intel.sectors} />
      </section>

      {/* Phase 5 + Phase 6: Index Contribution + Reversal Detector */}
      <section className="grid gap-4 lg:grid-cols-2">
        <IndexContribution niftyContribution={intel.niftyContribution} />
        <ReversalDetector reversal={intel.reversal} />
      </section>

      {/* Phase 11: Trade Opportunities */}
      <section>
        <TradeOpportunities opportunities={intel.opportunities} />
      </section>

      {/* Phase 9: AI Insights */}
      <section>
        <AiInsightPanel insights={intel.insights} />
      </section>

      {/* Existing: Indian Market Gainers/Losers */}
      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <div className="h-1 w-8 bg-groww-accent rounded-full" />
          <h2 className="text-lg font-bold text-white">Indian Market</h2>
          <span className="text-[10px] bg-white/5 text-groww-muted px-2 py-0.5 rounded border border-white/5">NSE/BSE</span>
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="glass rounded-2xl p-4">
            <h3 className="mb-2 text-sm font-bold text-groww-accent flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-groww-accent" />
              NSE Top Gainers
            </h3>
            <div className="divide-y divide-groww-border/40">
              {indian.gainers.map((row) => (
                <MoverRow key={row.symbol} row={row} />
              ))}
              {indian.gainers.length === 0 && <p className="text-xs text-groww-muted py-4 text-center">No active gainers</p>}
            </div>
          </div>
          <div className="glass rounded-2xl p-4">
            <h3 className="mb-2 text-sm font-bold text-groww-danger flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-groww-danger" />
              NSE Top Losers
            </h3>
            <div className="divide-y divide-groww-border/40">
              {indian.losers.map((row) => (
                <MoverRow key={row.symbol} row={row} />
              ))}
              {indian.losers.length === 0 && <p className="text-xs text-groww-muted py-4 text-center">No active losers</p>}
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <div className="text-center text-[10px] text-groww-muted/50 py-2">
        {intel.updatedAt && `Last updated: ${new Date(intel.updatedAt).toLocaleTimeString()}`}
        {' \u2022 Data refreshes every 60s \u2022 Real-time alerts via WebSocket'}
      </div>
    </div>
  );
}
