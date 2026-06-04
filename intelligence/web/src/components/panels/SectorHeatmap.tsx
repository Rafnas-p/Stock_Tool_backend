import { motion } from 'framer-motion';

const SECTORS = ['Financials', 'IT', 'Energy', 'Pharma', 'Auto', 'Metals', 'Media', 'Realty'];

/** Stylized relative-strength tiles — replace with live sector API feed. */
export function SectorHeatmap({
  activeSector,
  strength,
}: {
  activeSector: string | null;
  strength: number | null;
}) {
  return (
    <div className="grid grid-cols-4 gap-2">
      {SECTORS.map((s) => {
        const on = activeSector && s === activeSector;
        const base = on && strength != null ? strength : 0.35 + (s.length % 7) * 0.08;
        const opacity = Math.min(1, Math.max(0.15, base));
        return (
          <motion.div
            key={s}
            layout
            title={s}
            className="rounded-md border border-slate-700/80 bg-slate-900/60 px-2 py-3 text-center text-[10px] font-medium text-slate-300"
            animate={{ opacity: 0.35 + opacity * 0.65 }}
          >
            {s}
          </motion.div>
        );
      })}
    </div>
  );
}
