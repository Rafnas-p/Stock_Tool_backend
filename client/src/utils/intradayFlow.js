/**
 * Approximate buy vs sell from OHLCV using the same rule as the main chart volume histogram:
 * a bar is "buy-leaning" when close >= previous close, else "sell-leaning".
 * First bar of the series uses close vs open when there is no prior close.
 *
 * @param {Array<{time:number,open:number,high:number,low:number,close:number,volume?:number}>} candles
 * @param {{ windowSec?: number, anchorSec?: number }} [opts]
 */
export function computeRollingFlow(candles, opts = {}) {
  const windowSec = opts.windowSec ?? 15 * 60;
  if (!candles?.length) return null;

  const sorted = [...candles].sort((a, b) => a.time - b.time);
  const anchorSec =
    opts.anchorSec != null && Number.isFinite(opts.anchorSec)
      ? opts.anchorSec
      : sorted[sorted.length - 1]?.time;
  if (anchorSec == null) return null;

  const startSec = anchorSec - windowSec;

  let buyVolume = 0;
  let sellVolume = 0;
  let buyBars = 0;
  let sellBars = 0;
  /** @type {Array<{time:number,volume:number,buySide:boolean}>} */
  const barsInWindow = [];

  for (let i = 0; i < sorted.length; i++) {
    const c = sorted[i];
    if (c.time < startSec || c.time > anchorSec) continue;

    const vol = Number(c.volume) || 0;
    const prevClose = i > 0 ? sorted[i - 1].close : null;
    const buySide =
      prevClose == null ? Number(c.close) >= Number(c.open) : Number(c.close) >= Number(prevClose);

    if (buySide) {
      buyBars += 1;
      buyVolume += vol;
    } else {
      sellBars += 1;
      sellVolume += vol;
    }
    barsInWindow.push({ time: c.time, volume: vol, buySide });
  }

  const totalVolume = buyVolume + sellVolume;
  const netDelta = buyVolume - sellVolume;
  const totalBars = buyBars + sellBars;

  return {
    anchorSec,
    startSec,
    windowSec,
    buyBars,
    sellBars,
    totalBars,
    buyVolume,
    sellVolume,
    totalVolume,
    netDelta,
    buyVolumePct: totalVolume > 0 ? buyVolume / totalVolume : null,
    barsInWindow,
  };
}
