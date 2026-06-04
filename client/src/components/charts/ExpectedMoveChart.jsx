import { useEffect, useRef } from 'react';
import { ColorType, createChart, CrosshairMode, LineStyle } from 'lightweight-charts';

/**
 * @param {{
 *  primary: Array<{time:number,value:number,metadata:any}>,
 *  alternate: Array<{time:number,value:number}>,
 *  invalidation: Array<{time:number,value:number}>,
 *  bands: Array<{time:number,upper:number,lower:number}>,
 *  levels?: { support?: Array<{price:number}>, resistance?: Array<{price:number}> },
 *  onChartReady?: (chart:any)=>void
 * }} props
 */
export default function ExpectedMoveChart({ primary, alternate, invalidation, bands, levels, onChartReady }) {
  const wrapRef = useRef(null);
  const tipRef = useRef(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el || !primary?.length) return;

    const chart = createChart(el, {
      layout: {
        background: { type: ColorType.Solid, color: 'transparent' },
        textColor: '#94a3b8',
      },
      grid: {
        vertLines: { color: 'rgba(148,163,184,0.05)' },
        horzLines: { color: 'rgba(148,163,184,0.05)' },
      },
      crosshair: { mode: CrosshairMode.Normal },
      rightPriceScale: { borderColor: 'rgba(148,163,184,0.15)' },
      timeScale: { borderColor: 'rgba(148,163,184,0.15)', timeVisible: true, secondsVisible: true },
      width: el.clientWidth,
      height: Math.min(560, Math.max(340, Math.floor(window.innerHeight * 0.48))),
      localization: {
        timeFormatter: (time) => new Date(time * 1000).toLocaleString(),
      },
    });
    onChartReady?.(chart);

    const upperLine = chart.addLineSeries({ color: 'rgba(91,140,255,0.15)', lineWidth: 1 });
    const lowerLine = chart.addLineSeries({ color: 'rgba(91,140,255,0.15)', lineWidth: 1 });
    
    const pSeries = chart.addLineSeries({ color: '#5b8cff', lineWidth: 3, title: 'Primary' });
    const aSeries = chart.addLineSeries({ 
      color: '#fbbf24', 
      lineWidth: 2, 
      lineStyle: LineStyle.Dashed,
      title: 'Alternate' 
    });
    const iSeries = chart.addLineSeries({ 
      color: '#ff5a5f', 
      lineWidth: 2, 
      lineStyle: LineStyle.Dotted,
      title: 'Invalidation' 
    });

    const safeBands = bands || [];
    const safeAlt = alternate || [];
    const safeInv = invalidation || [];

    upperLine.setData(safeBands.map((b) => ({ time: b.time, value: b.upper })));
    lowerLine.setData(safeBands.map((b) => ({ time: b.time, value: b.lower })));
    pSeries.setData(primary);
    aSeries.setData(safeAlt);
    iSeries.setData(safeInv);

    // Shaded Area (Lightweight charts doesn't have native area between two lines, but we can simulate with area series)
    // For now we rely on the thin band lines to avoid complexity.

    const res = levels?.resistance || [];
    const sup = levels?.support || [];
    res.slice(0, 3).forEach((r) => {
      pSeries.createPriceLine({
        price: r.price,
        color: 'rgba(255,90,95,0.3)',
        lineWidth: 1,
        lineStyle: LineStyle.Solid,
        axisLabelVisible: true,
        title: 'R',
      });
    });
    sup.slice(-3).forEach((s) => {
      pSeries.createPriceLine({
        price: s.price,
        color: 'rgba(0,211,149,0.3)',
        lineWidth: 1,
        lineStyle: LineStyle.Solid,
        axisLabelVisible: true,
        title: 'S',
      });
    });

    chart.timeScale().fitContent();

    const tip = tipRef.current;
    chart.subscribeCrosshairMove((param) => {
      if (!tip) return;
      if (!param?.time || !param.point) {
        tip.style.display = 'none';
        return;
      }
      const dt = new Date(param.time * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const data = param.seriesData.get(pSeries);
      if (!data) return;

      const meta = data.metadata || {};
      tip.style.display = 'block';
      tip.style.left = `${Math.max(12, Math.min(param.point.x + 12, el.clientWidth - 260))}px`;
      tip.style.top = `${Math.max(12, Math.min(param.point.y + 12, el.clientHeight - 200))}px`;
      
      tip.innerHTML = `
        <div class="space-y-1.5">
          <div class="flex items-center justify-between border-b border-white/10 pb-1 mb-1">
            <span class="text-white font-bold">${dt}</span>
            <span class="text-groww-accent2 font-bold">${meta.confidence ?? 0}% Conf.</span>
          </div>
          <div class="flex justify-between gap-4">
            <span class="text-groww-muted uppercase text-[10px] font-bold">Price</span>
            <span class="text-white font-mono">${data.value.toFixed(2)}</span>
          </div>
          <div class="flex justify-between gap-4">
            <span class="text-groww-muted uppercase text-[10px] font-bold">Momentum</span>
            <span class="text-white">${meta.momentum ?? '—'}</span>
          </div>
          <div class="flex justify-between gap-4">
            <span class="text-groww-muted uppercase text-[10px] font-bold">VWAP</span>
            <span class="text-white">${meta.vwapStatus ?? '—'}</span>
          </div>
          <div class="flex justify-between gap-4">
            <span class="text-groww-muted uppercase text-[10px] font-bold">Volatility</span>
            <span class="text-white">${meta.volatility ?? '—'}</span>
          </div>
          ${meta.note ? `<div class="mt-2 text-[10px] text-groww-accent bg-groww-accent/10 px-2 py-1 rounded italic">${meta.note}</div>` : ''}
        </div>
      `;
    });

    const ro = new ResizeObserver(() => {
      if (!wrapRef.current) return;
      chart.applyOptions({ width: wrapRef.current.clientWidth });
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      chart.remove();
      onChartReady?.(null);
    };
  }, [primary, alternate, invalidation, bands, levels, onChartReady]);

  if (!primary?.length) {
    return (
      <div className="flex h-72 items-center justify-center text-sm text-groww-muted">
        No probabilistic forecast data available
      </div>
    );
  }

  return (
    <div className="relative group">
      <div
        ref={tipRef}
        className="pointer-events-none absolute z-50 hidden rounded-2xl border border-groww-border/80 bg-black/80 p-3 text-xs shadow-2xl backdrop-blur-2xl ring-1 ring-white/10"
        style={{ width: 240 }}
      />
      <div ref={wrapRef} className="w-full min-h-[360px]" />
      
      {/* Legend Overlay */}
      <div className="absolute top-4 left-4 flex gap-4 pointer-events-none">
        <div className="flex items-center gap-1.5">
          <div className="h-0.5 w-4 bg-[#5b8cff]" />
          <span className="text-[10px] font-bold text-white uppercase tracking-tighter">Primary</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="h-0.5 w-4 bg-[#fbbf24] border-t border-dashed" />
          <span className="text-[10px] font-bold text-white uppercase tracking-tighter opacity-70">Alternate</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="h-0.5 w-4 bg-[#ff5a5f] border-t border-dotted" />
          <span className="text-[10px] font-bold text-white uppercase tracking-tighter opacity-70">Invalidation</span>
        </div>
      </div>
    </div>
  );
}

