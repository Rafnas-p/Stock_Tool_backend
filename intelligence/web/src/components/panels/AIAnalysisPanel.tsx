import { motion, AnimatePresence } from 'framer-motion';
import type { IntelligenceSnapshot } from '../../types/intelligence';

export function AIAnalysisPanel({ snap }: { snap: IntelligenceSnapshot | null }) {
  return (
    <div className="flex h-full flex-col rounded-xl border border-slate-700/80 bg-slate-950/60 p-4 shadow-xl backdrop-blur">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold tracking-tight text-slate-100">Live AI analysis</h2>
        <span className="text-[10px] uppercase text-slate-500">Updates each candle</span>
      </div>
      <AnimatePresence mode="wait">
        {snap ? (
          <motion.ul
            key={snap.asOf}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.2 }}
            className="space-y-2 text-sm text-slate-300"
          >
            {snap.reasons.slice(0, 8).map((r) => (
              <li key={r} className="flex gap-2 rounded-md bg-slate-900/70 px-2 py-1.5">
                <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-cyan-400/90" />
                <span>{r}</span>
              </li>
            ))}
          </motion.ul>
        ) : (
          <motion.p
            key="empty"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="text-sm text-slate-500"
          >
            Waiting for stream…
          </motion.p>
        )}
      </AnimatePresence>
      {snap?.alerts?.length ? (
        <div className="mt-4 border-t border-slate-800 pt-3">
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-amber-300/90">
            Alerts
          </p>
          <ul className="space-y-1 text-xs text-amber-100/90">
            {snap.alerts.map((a) => (
              <li key={a}>• {a}</li>
            ))}
          </ul>
        </div>
      ) : null}
      
      <AnimatePresence>
        {snap?.shortSellAnalysis?.isPerfectTime && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="mt-4 overflow-hidden rounded-lg border border-red-500/30 bg-red-950/40 p-3"
          >
            <div className="mb-2 flex items-center gap-2">
              <span className="flex h-2 w-2 rounded-full bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.8)] animate-pulse" />
              <h3 className="text-sm font-bold text-red-400">Short Sell Opportunity Detected!</h3>
            </div>
            <ul className="space-y-1.5 text-xs text-red-200">
              {snap.shortSellAnalysis.reasons.map((r) => (
                <li key={r.code} className="flex gap-1.5">
                  <span className="text-red-500">•</span>
                  <span>{r.message}</span>
                </li>
              ))}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
