import { motion } from 'framer-motion';

export function NewsSentimentPanel({
  score,
  headline,
}: {
  score: number;
  headline: string;
}) {
  const skew = Math.max(-1, Math.min(1, score));
  return (
    <div className="rounded-lg border border-slate-700/80 bg-slate-900/50 p-3">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-xs font-semibold text-slate-300">News sentiment</span>
        <span className="text-xs text-slate-500">{skew.toFixed(2)}</span>
      </div>
      <motion.div
        className="mb-2 h-1.5 rounded-full bg-slate-800"
        layout
      >
        <motion.div
          className="h-1.5 rounded-full bg-gradient-to-r from-rose-500 via-slate-500 to-emerald-400"
          style={{ width: `${50 + skew * 50}%` }}
        />
      </motion.div>
      <p className="text-xs leading-relaxed text-slate-400">{headline}</p>
    </div>
  );
}
