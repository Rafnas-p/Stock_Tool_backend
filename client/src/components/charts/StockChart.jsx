import { useEffect, useRef } from 'react';
import { ColorType, createChart, CrosshairMode, LineStyle } from 'lightweight-charts';

/**
 * @param {{
 *  candles: Array<{time:number,open:number,high:number,low:number,close:number,volume:number}>,
 *  chartType: 'candle'|'line',
 *  intraday?: {
 *    series?: {
 *      vwap?: Array<{time:number,value:number}>,
 *      ema9?: Array<{time:number,value:number}>,
 *      ema20?: Array<{time:number,value:number}>,
 *      bb?: { upper?: Array<{time:number,value:number}>, lower?: Array<{time:number,value:number}> },
 *    },
 *  },
 *  levels?: { support?: Array<{price:number}>, resistance?: Array<{price:number}> },
 *  currentPrice?: number,
 *  showOverlays?: boolean,
 * }} props
 */
export default function StockChart({ candles, chartType, intraday, levels, currentPrice, showOverlays = true }) {
  const wrapRef = useRef(null);
  const chartRef = useRef(null);
  const tipRef = useRef(null);

  const mainSeriesRef = useRef(null);
  const lineSeriesRef = useRef(null);
  const volSeriesRef = useRef(null);
  const overlayRefs = useRef({});
  const levelLineRefs = useRef([]);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;

    const chart = createChart(el, {
      layout: {
        background: { type: ColorType.Solid, color: 'transparent' },
        textColor: '#94a3b8',
      },
      grid: {
        vertLines: { color: 'rgba(148,163,184,0.08)' },
        horzLines: { color: 'rgba(148,163,184,0.08)' },
      },
      crosshair: { mode: CrosshairMode.Normal },
      rightPriceScale: { borderColor: 'rgba(148,163,184,0.15)' },
      timeScale: { borderColor: 'rgba(148,163,184,0.15)', timeVisible: true, secondsVisible: true },
      width: el.clientWidth,
      height: Math.min(640, Math.max(420, Math.floor(window.innerHeight * 0.55))),
      localization: {
        timeFormatter: (time) => new Date(time * 1000).toLocaleString(),
      },
    });
    chartRef.current = chart;

    mainSeriesRef.current = chart.addCandlestickSeries({
      upColor: '#00d395',
      downColor: '#ff5a5f',
      borderVisible: false,
      wickUpColor: '#00d395',
      wickDownColor: '#ff5a5f',
    });
    lineSeriesRef.current = chart.addLineSeries({
      color: '#5b8cff',
      lineWidth: 2,
      visible: false,
    });
    volSeriesRef.current = chart.addHistogramSeries({
      priceFormat: { type: 'volume' },
      priceScaleId: '',
    });
    volSeriesRef.current.priceScale().applyOptions({ scaleMargins: { top: 0.75, bottom: 0 } });
    mainSeriesRef.current.priceScale().applyOptions({ scaleMargins: { top: 0.05, bottom: 0.2 } });

    overlayRefs.current.vwap = chart.addLineSeries({ color: 'rgba(168, 85, 247, 0.85)', lineWidth: 1, title: 'VWAP' });
    overlayRefs.current.ema9 = chart.addLineSeries({ color: 'rgba(251, 191, 36, 0.9)', lineWidth: 1, title: 'EMA9' });
    overlayRefs.current.ema20 = chart.addLineSeries({ color: 'rgba(59, 130, 246, 0.85)', lineWidth: 1, title: 'EMA20' });
    overlayRefs.current.bbUpper = chart.addLineSeries({ color: 'rgba(148, 163, 184, 0.35)', lineWidth: 1, lineStyle: 2 });
    overlayRefs.current.bbLower = chart.addLineSeries({ color: 'rgba(148, 163, 184, 0.35)', lineWidth: 1, lineStyle: 2 });

    // Support / Resistance levels
    const sLines = [];
    const sup = levels?.support || [];
    const res = levels?.resistance || [];
    sup.slice(-3).forEach((s) => {
      const line = mainSeriesRef.current.createPriceLine({
        price: s.price,
        color: 'rgba(0,211,149,0.45)',
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: `S ${s.price.toFixed(2)}`,
      });
      sLines.push(line);
    });
    res.slice(0, 3).forEach((r) => {
      const line = mainSeriesRef.current.createPriceLine({
        price: r.price,
        color: 'rgba(255,90,95,0.45)',
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: `R ${r.price.toFixed(2)}`,
      });
      sLines.push(line);
    });
    // Current price line
    if (currentPrice != null) {
      const cpLine = mainSeriesRef.current.createPriceLine({
        price: currentPrice,
        color: 'rgba(91,140,255,0.7)',
        lineWidth: 1,
        lineStyle: LineStyle.Solid,
        axisLabelVisible: true,
        title: 'Live',
      });
      sLines.push(cpLine);
    }
    levelLineRefs.current = sLines;

    // Crosshair tooltip
    const tip = tipRef.current;
    chart.subscribeCrosshairMove((param) => {
      if (!tip) return;
      if (!param?.time || !param.point) {
        tip.style.display = 'none';
        return;
      }
      const dt = new Date(param.time * 1000).toLocaleString([], {
        month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
      });
      const ohlc = param.seriesData.get(mainSeriesRef.current);
      const vol = param.seriesData.get(volSeriesRef.current);
      if (!ohlc) { tip.style.display = 'none'; return; }

      const chg = ohlc.close - ohlc.open;
      const chgPct = ohlc.open ? ((chg / ohlc.open) * 100).toFixed(2) : '—';
      const chgColor = chg >= 0 ? 'text-emerald-300' : 'text-rose-300';

      tip.style.display = 'block';
      tip.style.left = `${Math.max(12, Math.min(param.point.x + 14, el.clientWidth - 220))}px`;
      tip.style.top = `${Math.max(12, Math.min(param.point.y + 14, el.clientHeight - 200))}px`;
      tip.innerHTML = `
        <div class="space-y-1">
          <div class="text-[10px] font-bold text-white/70 border-b border-white/10 pb-1 mb-1">${dt}</div>
          <div class="flex justify-between gap-3"><span class="text-[10px] text-white/50">O</span><span class="font-mono text-xs text-white">${ohlc.open?.toFixed(2)}</span></div>
          <div class="flex justify-between gap-3"><span class="text-[10px] text-white/50">H</span><span class="font-mono text-xs text-white">${ohlc.high?.toFixed(2)}</span></div>
          <div class="flex justify-between gap-3"><span class="text-[10px] text-white/50">L</span><span class="font-mono text-xs text-white">${ohlc.low?.toFixed(2)}</span></div>
          <div class="flex justify-between gap-3"><span class="text-[10px] text-white/50">C</span><span class="font-mono text-xs font-bold ${chgColor}">${ohlc.close?.toFixed(2)}</span></div>
          <div class="flex justify-between gap-3 border-t border-white/10 pt-1"><span class="text-[10px] text-white/50">Chg</span><span class="text-xs font-bold ${chgColor}">${chg >= 0 ? '+' : ''}${chgPct}%</span></div>
          ${vol ? `<div class="flex justify-between gap-3"><span class="text-[10px] text-white/50">Vol</span><span class="font-mono text-xs text-white">${fmtTipVol(vol.value)}</span></div>` : ''}
        </div>
      `;
    });

    const ro = new ResizeObserver(() => {
      if (!wrapRef.current || !chartRef.current) return;
      chart.applyOptions({ width: wrapRef.current.clientWidth });
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      chart.remove();
      chartRef.current = null;
      mainSeriesRef.current = null;
      lineSeriesRef.current = null;
      volSeriesRef.current = null;
      overlayRefs.current = {};
      levelLineRefs.current = [];
    };
  }, []);

  // Separate effect for updating data to prevent re-creation and zoom reset
  useEffect(() => {
    if (!chartRef.current || !candles?.length) return;
    
    const sorted = [...candles].sort((a, b) => a.time - b.time);

    const candleData = sorted.map((c) => ({
      time: c.time,
      open: c.open,
      high: c.high,
      low: c.low,
      close: c.close,
    }));
    const lineData = sorted.map((c) => ({ time: c.time, value: c.close }));
    const volData = sorted.map((c, i) => {
      const prev = sorted[i - 1];
      const up = !prev || c.close >= prev.close;
      return {
        time: c.time,
        value: c.volume ?? 0,
        color: up ? 'rgba(0,211,149,0.35)' : 'rgba(255,90,95,0.35)',
      };
    });

    // Determine if this is the first load by checking if series currently has data
    // If it's the first time data is set, we can call fitContent()
    const isFirstLoad = !mainSeriesRef.current?.data?.()?.length;

    mainSeriesRef.current?.setData(candleData);
    lineSeriesRef.current?.setData(lineData);
    volSeriesRef.current?.setData(volData);

    if (chartType === 'line') {
      mainSeriesRef.current?.applyOptions({ visible: false });
      lineSeriesRef.current?.applyOptions({ visible: true });
    } else {
      mainSeriesRef.current?.applyOptions({ visible: true });
      lineSeriesRef.current?.applyOptions({ visible: false });
    }

    const s = showOverlays ? intraday?.series : null;
    if (s?.vwap?.length && overlayRefs.current.vwap) overlayRefs.current.vwap.setData(s.vwap);
    else if (overlayRefs.current.vwap) overlayRefs.current.vwap.setData([]);

    if (s?.ema9?.length && overlayRefs.current.ema9) overlayRefs.current.ema9.setData(s.ema9);
    else if (overlayRefs.current.ema9) overlayRefs.current.ema9.setData([]);

    if (s?.ema20?.length && overlayRefs.current.ema20) overlayRefs.current.ema20.setData(s.ema20);
    else if (overlayRefs.current.ema20) overlayRefs.current.ema20.setData([]);

    if (s?.bb?.upper?.length && overlayRefs.current.bbUpper) overlayRefs.current.bbUpper.setData(s.bb.upper);
    else if (overlayRefs.current.bbUpper) overlayRefs.current.bbUpper.setData([]);

    if (s?.bb?.lower?.length && overlayRefs.current.bbLower) overlayRefs.current.bbLower.setData(s.bb.lower);
    else if (overlayRefs.current.bbLower) overlayRefs.current.bbLower.setData([]);

    // Only fit content on the initial load, not on subsequent WebSocket ticks
    if (isFirstLoad) {
      chartRef.current.timeScale().fitContent();
    }
  }, [candles, chartType, intraday, showOverlays, levels, currentPrice]);

  if (!candles?.length) {
    return <div className="flex h-72 items-center justify-center text-sm text-groww-muted">No chart data</div>;
  }

  // Compute quick stats for the legend
  const sorted = [...candles].sort((a, b) => a.time - b.time);
  const last = sorted[sorted.length - 1];
  const first = sorted[0];
  const hi = Math.max(...sorted.map(c => c.high));
  const lo = Math.min(...sorted.map(c => c.low));
  const totalVol = sorted.reduce((s, c) => s + (c.volume || 0), 0);
  const chg = last && first ? last.close - first.close : 0;
  const chgPct = first?.close ? ((chg / first.close) * 100).toFixed(2) : '—';
  const vwapVal = intraday?.series?.vwap?.length
    ? intraday.series.vwap[intraday.series.vwap.length - 1]?.value
    : null;

  return (
    <div className="relative">
      {/* Tooltip */}
      <div
        ref={tipRef}
        className="pointer-events-none absolute z-50 hidden rounded-xl border border-white/10 bg-black/85 p-2.5 text-xs shadow-xl backdrop-blur-xl"
        style={{ width: 200 }}
      />

      {/* Legend overlay */}
      <div className="absolute top-3 left-3 z-40 pointer-events-none space-y-1.5">
        <div className="flex flex-wrap gap-3 text-[10px] font-bold">
          <span className="text-white/80">
            Range: <span className="text-white">{lo.toFixed(2)} – {hi.toFixed(2)}</span>
          </span>
          <span className={chg >= 0 ? 'text-emerald-300' : 'text-rose-300'}>
            {chg >= 0 ? '+' : ''}{chgPct}%
          </span>
        </div>
        <div className="flex flex-wrap gap-3 text-[10px]">
          <span className="flex items-center gap-1">
            <span className="inline-block h-[2px] w-3 bg-[rgba(168,85,247,0.85)]" /> VWAP{vwapVal ? ` ${vwapVal.toFixed(2)}` : ''}
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block h-[2px] w-3 bg-[rgba(251,191,36,0.9)]" /> EMA9
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block h-[2px] w-3 bg-[rgba(59,130,246,0.85)]" /> EMA20
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block h-[2px] w-3 bg-[rgba(148,163,184,0.35)]" /> BB
          </span>
        </div>
        {levels && (
          <div className="flex flex-wrap gap-2 text-[10px]">
            {levels.support?.slice(-2).map((s, i) => (
              <span key={`ls-${i}`} className="text-emerald-400/70">▬ S{i+1} {s.price?.toFixed(2)}</span>
            ))}
            {levels.resistance?.slice(0, 2).map((r, i) => (
              <span key={`lr-${i}`} className="text-rose-400/70">▬ R{i+1} {r.price?.toFixed(2)}</span>
            ))}
          </div>
        )}
        {currentPrice != null && (
          <div className="text-[10px]">
            <span className="rounded bg-blue-500/20 px-1.5 py-0.5 text-blue-300 font-bold">
              Live: {currentPrice.toFixed(2)}
            </span>
          </div>
        )}
      </div>

      {/* Chart container */}
      <div ref={wrapRef} className="w-full min-h-[360px]" />
    </div>
  );
}

function fmtTipVol(n) {
  if (n == null || !Number.isFinite(n)) return '—';
  if (n >= 1e9) return `${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(2)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
  return String(Math.round(n));
}
