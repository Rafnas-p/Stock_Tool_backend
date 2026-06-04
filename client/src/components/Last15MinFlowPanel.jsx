import { useMemo } from 'react';
import { computeRollingFlow } from '../utils/intradayFlow.js';

function fmtVol(n) {
  if (n == null || !Number.isFinite(n)) return '—';
  if (n >= 1e9) return `${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(2)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(2)}K`;
  return String(Math.round(n));
}

/**
 * @param {{
 *  candles: Array<{time:number,open:number,high:number,low:number,close:number,volume?:number}>,
 *  wsLive?: boolean,
 * }} props
 */
export default function Last15MinFlowPanel({ candles, wsLive }) {
  const flow = useMemo(() => computeRollingFlow(candles, { windowSec: 15 * 60 }), [candles]);

  if (!candles?.length || !flow) return null;

  if (!flow.totalBars) {
    return (
      <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-sm text-groww-muted">
        <span className="font-semibold text-white">Last 15 minutes — flow</span>
        <p className="mt-1 text-[12px]">
          No bars fall in the trailing 15-minute window for the latest timestamp on this chart (sparse interval or
          stale session).
        </p>
      </div>
    );
  }

  const maxBarVol = Math.max(...flow.barsInWindow.map((b) => b.volume), 1);

  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-white">Last 15 minutes — flow</h3>
          <p className="mt-0.5 text-[11px] leading-relaxed text-groww-muted">
            Buy/sell split is an OHLCV approximation (close vs previous close), not exchange order-book data.
            {wsLive ? ' Updates with the live 1D WebSocket feed.' : ''}
          </p>
        </div>
        <span className="shrink-0 rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-groww-muted">
          Window {flow.windowSec / 60}m
        </span>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="Buy-leaning bars" value={String(flow.buyBars)} tone="buy" />
        <Stat label="Sell-leaning bars" value={String(flow.sellBars)} tone="sell" />
        <Stat label="Total volume" value={fmtVol(flow.totalVolume)} tone="neutral" />
        <Stat
          label="Buy % of vol"
          value={flow.buyVolumePct != null ? `${(flow.buyVolumePct * 100).toFixed(1)}%` : '—'}
          tone="neutral"
        />
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-groww-muted">
        <span>
          Buy vol <span className="font-semibold text-emerald-300">{fmtVol(flow.buyVolume)}</span>
          {' · '}
          Sell vol <span className="font-semibold text-rose-300">{fmtVol(flow.sellVolume)}</span>
        </span>
        <span>
          Net delta{' '}
          <span className={flow.netDelta >= 0 ? 'font-semibold text-emerald-300' : 'font-semibold text-rose-300'}>
            {flow.netDelta >= 0 ? '+' : ''}
            {fmtVol(flow.netDelta)}
          </span>
        </span>
      </div>

      <div className="mt-3">
        <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wide text-groww-muted">
          Volume by bar (chronological)
        </p>
        <div
          className="flex h-16 items-end gap-px rounded-lg bg-black/20 px-1 pb-1 pt-2"
          role="img"
          aria-label="Last 15 minutes volume bars colored by buy or sell lean"
        >
          {flow.barsInWindow.map((b) => {
            const h = Math.max(8, Math.round((b.volume / maxBarVol) * 56));
            const bg = b.buySide ? 'bg-emerald-500/70' : 'bg-rose-500/70';
            return (
              <div
                key={b.time}
                title={`t=${b.time} vol=${b.volume} ${b.buySide ? 'buy-lean' : 'sell-lean'}`}
                className={`min-w-[3px] flex-1 rounded-sm ${bg}`}
                style={{ height: `${h}px` }}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value, tone }) {
  const valCls =
    tone === 'buy' ? 'text-emerald-300' : tone === 'sell' ? 'text-rose-300' : 'text-white';
  return (
    <div className="rounded-xl bg-white/5 px-3 py-2">
      <p className="text-[10px] uppercase tracking-wide text-groww-muted">{label}</p>
      <p className={`text-sm font-semibold tabular-nums ${valCls}`}>{value}</p>
    </div>
  );
}
