import { motion } from 'framer-motion';

const MAP: Record<string, string> = {
  STRONG_BUY: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
  BUY: 'bg-emerald-500/10 text-emerald-200 border-emerald-500/30',
  WAIT: 'bg-slate-500/15 text-slate-200 border-slate-500/35',
  NO_TRADE: 'bg-rose-500/15 text-rose-200 border-rose-500/35',
  SELL: 'bg-amber-500/15 text-amber-200 border-amber-500/35',
  STRONG_SELL: 'bg-rose-500/25 text-rose-100 border-rose-500/45',
  REVERSAL_ALERT: 'bg-violet-500/20 text-violet-100 border-violet-500/40',
};

export function MarketStateBadge({ state }: { state: string }) {
  const cls = MAP[state] ?? MAP.WAIT;
  return (
    <motion.span
      layout
      className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold tracking-wide ${cls}`}
    >
      {state.replace(/_/g, ' ')}
    </motion.span>
  );
}
