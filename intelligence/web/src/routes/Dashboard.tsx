import { useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useIntelligenceStore } from '../store/useIntelligenceStore';
import { connectIntelSocket } from '../lib/socket';
import { IntradayIntelChart } from '../components/chart/IntradayIntelChart';
import { AIAnalysisPanel } from '../components/panels/AIAnalysisPanel';
import { MarketStateBadge } from '../components/panels/MarketStateBadge';
import { ConfidenceMeter } from '../components/panels/ConfidenceMeter';
import { RiskMeter } from '../components/panels/RiskMeter';
import { SectorHeatmap } from '../components/panels/SectorHeatmap';
import { NewsSentimentPanel } from '../components/panels/NewsSentimentPanel';
import { VwapScanner } from '../components/VwapScanner';

export default function Dashboard() {
  const symbol = useIntelligenceStore((s) => s.symbol);
  const snapshot = useIntelligenceStore((s) => s.snapshot);
  const connected = useIntelligenceStore((s) => s.connected);
  const setSnapshot = useIntelligenceStore((s) => s.setSnapshot);
  const setConnected = useIntelligenceStore((s) => s.setConnected);
  const setError = useIntelligenceStore((s) => s.setError);
  const setSymbol = useIntelligenceStore((s) => s.setSymbol);

  useEffect(() => {
    const socket = connectIntelSocket(
      symbol,
      (s) => setSnapshot(s),
      (ok, err) => {
        setConnected(ok);
        setError(err ?? null);
      }
    );
    return () => {
      socket.emit('intel:unsubscribe', { symbol });
      socket.close();
    };
  }, [symbol, setConnected, setError, setSnapshot]);

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 text-slate-100">
      <header className="border-b border-slate-800 bg-slate-950/70 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-4">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Intelligence desk</p>
            <h1 className="text-xl font-semibold text-slate-50">Realtime intraday intelligence</h1>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <input
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm outline-none ring-cyan-500/40 focus:ring-2"
              value={symbol}
              onChange={(e) => setSymbol(e.target.value)}
              placeholder="Symbol e.g. RELIANCE.NS"
            />
            <span
              className={`rounded-full px-3 py-1 text-xs font-medium ${
                connected ? 'bg-emerald-500/15 text-emerald-300' : 'bg-rose-500/15 text-rose-200'
              }`}
            >
              {connected ? 'Live' : 'Offline'}
            </span>
            {snapshot ? <MarketStateBadge state={snapshot.classification} /> : null}
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-7xl gap-6 px-4 py-6 lg:grid-cols-[minmax(0,2fr)_minmax(320px,1fr)]">
        <motion.section layout className="space-y-4">
          
          {/* Always Visible Unique Short Sell Module */}
          {snapshot?.shortSellAnalysis && (
            <motion.div
              layout
              className={`overflow-hidden rounded-xl border-2 p-5 backdrop-blur transition-all duration-500 ${
                snapshot.shortSellAnalysis.isPerfectTime
                  ? 'border-red-500/50 bg-red-950/80 shadow-2xl shadow-red-900/20'
                  : 'border-slate-700/50 bg-slate-900/50'
              }`}
            >
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <span
                    className={`flex h-3 w-3 rounded-full ${
                      snapshot.shortSellAnalysis.isPerfectTime
                        ? 'bg-red-500 shadow-[0_0_12px_rgba(239,68,68,1)] animate-pulse'
                        : 'bg-slate-500'
                    }`}
                  />
                  <h2
                    className={`text-lg font-black tracking-wide uppercase ${
                      snapshot.shortSellAnalysis.isPerfectTime ? 'text-red-400' : 'text-slate-400'
                    }`}
                  >
                    Short Sell Radar
                  </h2>
                </div>
                <div className="text-right flex items-end gap-2">
                  <p className={`text-xs font-bold uppercase ${snapshot.shortSellAnalysis.isPerfectTime ? 'text-red-500/70' : 'text-slate-500'}`}>
                    AI Score:
                  </p>
                  <p className={`text-2xl font-black leading-none ${snapshot.shortSellAnalysis.isPerfectTime ? 'text-red-400' : 'text-slate-300'}`}>
                    {snapshot.shortSellAnalysis.score.toFixed(0)}
                    <span className={`text-sm ${snapshot.shortSellAnalysis.isPerfectTime ? 'text-red-500/50' : 'text-slate-600'}`}>/100</span>
                  </p>
                </div>
              </div>

              {snapshot.shortSellAnalysis.isPerfectTime ? (
                <div className="grid gap-2 sm:grid-cols-2 mt-4 pt-4 border-t border-red-500/20">
                  <ul className="space-y-2 text-sm text-red-200">
                    {snapshot.shortSellAnalysis.reasons.map((r) => (
                      <li key={r.code} className="flex gap-2 items-start">
                        <span className="text-red-500 font-bold mt-0.5">›</span>
                        <span>{r.message}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="flex items-center justify-end">
                    <div className="rounded border border-red-500/30 bg-red-900/30 px-4 py-2 text-center text-red-300">
                      <p className="font-bold uppercase tracking-widest text-xs mb-1">Status</p>
                      <p className="font-black text-xl animate-pulse">EXECUTE SHORT</p>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="mt-2 text-sm text-slate-500 flex items-center justify-between">
                  <p>Monitoring for exhaustion patterns and breakdowns...</p>
                  {snapshot.shortSellAnalysis.reasons.length > 0 && (
                     <p className="text-slate-400 italic flex gap-1 items-center">
                        <span className="text-amber-500">⚠</span> {snapshot.shortSellAnalysis.reasons[0].message}
                     </p>
                  )}
                </div>
              )}
            </motion.div>
          )}

          {/* VWAP Scanner Module (Only shows for XAUUSD) */}
          <VwapScanner />

          <IntradayIntelChart symbol={symbol} snapshot={snapshot} />
          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-4">
              <ConfidenceMeter value={snapshot?.confidence01 ?? 0} />
              <div className="mt-4">
                <RiskMeter value={snapshot?.riskScore01 ?? 0} />
              </div>
              <dl className="mt-4 grid grid-cols-2 gap-3 text-xs text-slate-400">
                <div>
                  <dt className="text-slate-500">RSI(14)</dt>
                  <dd className="font-mono text-slate-200">
                    {snapshot?.indicators.rsi14?.toFixed(2) ?? '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">ADX(14)</dt>
                  <dd className="font-mono text-slate-200">
                    {snapshot?.indicators.adx14?.toFixed(2) ?? '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Rel. volume</dt>
                  <dd className="font-mono text-slate-200">
                    {snapshot?.relVolume != null ? snapshot.relVolume.toFixed(2) : '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Regime</dt>
                  <dd className="font-mono text-slate-200">{snapshot?.regime.label ?? '—'}</dd>
                </div>
              </dl>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-4">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
                Probabilistic projection
              </p>
              <p className="text-xs leading-relaxed text-slate-500">
                Fan shows median path with quantile envelope — updated after each candle closes. Not a single straight-line target.
              </p>
              <ul className="mt-3 space-y-2 text-xs text-slate-300">
                {snapshot?.projection.scenarios.map((s) => (
                  <li key={s.id} className="rounded-md bg-slate-900/70 px-2 py-2">
                    <span className="font-semibold text-slate-100">{s.label}</span>{' '}
                    <span className="text-slate-500">({(s.probability * 100).toFixed(0)}%)</span>
                    <div className="text-slate-400">{s.narrative}</div>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </motion.section>

        <aside className="space-y-4">
          <AIAnalysisPanel snap={snapshot} />
          <NewsSentimentPanel
            score={snapshot?.sentiment.score ?? 0}
            headline={snapshot?.sentiment.headline ?? ''}
          />
          <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-4">
            <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-400">
              Sector heatmap (relative)
            </p>
            <SectorHeatmap activeSector={snapshot?.sector?.sector ?? null} strength={snapshot?.sector?.strength ?? null} />
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-4 text-xs text-slate-400">
            <p className="font-semibold text-slate-200">Execution hints</p>
            <p className="mt-2">
              Stop:{' '}
              <span className="font-mono text-slate-100">
                {snapshot?.execution.suggestedStop?.toFixed(2) ?? '—'}
              </span>
            </p>
            <p className="mt-1">
              Targets:{' '}
              <span className="font-mono text-slate-100">
                {snapshot?.execution.targets.map((t) => t.toFixed(2)).join(' · ') || '—'}
              </span>
            </p>
          </div>
        </aside>
      </main>
    </div>
  );
}
