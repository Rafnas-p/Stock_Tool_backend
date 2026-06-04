import { useEffect, useRef } from 'react';
import {
  ColorType,
  createChart,
  CrosshairMode,
  type IChartApi,
  type ISeriesApi,
  type CandlestickData,
  type UTCTimestamp,
} from 'lightweight-charts';
import type { IntelligenceSnapshot } from '../../types/intelligence';

type Candle = CandlestickData;

function clsMarker(classification: string): { color: string; shape: 'arrowUp' | 'arrowDown'; position: 'belowBar' | 'aboveBar'; text: string } {
  if (classification === 'STRONG_BUY' || classification === 'BUY') {
    return { color: '#22c55e', shape: 'arrowUp', position: 'belowBar', text: classification };
  }
  if (classification === 'STRONG_SELL' || classification === 'SELL') {
    return { color: '#f97316', shape: 'arrowDown', position: 'aboveBar', text: classification };
  }
  if (classification === 'REVERSAL_ALERT') {
    return { color: '#a855f7', shape: 'arrowDown', position: 'aboveBar', text: 'REV' };
  }
  return { color: '#64748b', shape: 'arrowUp', position: 'belowBar', text: classification };
}

export function IntradayIntelChart({
  symbol,
  snapshot,
}: {
  symbol: string;
  snapshot: IntelligenceSnapshot | null;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candleRef = useRef<ISeriesApi<'Candlestick'> | null>(null);
  const p50Ref = useRef<ISeriesApi<'Line'> | null>(null);
  const bandUpperRef = useRef<ISeriesApi<'Line'> | null>(null);
  const bandLowerRef = useRef<ISeriesApi<'Line'> | null>(null);
  const vwapLineRef = useRef<ReturnType<ISeriesApi<'Candlestick'>['createPriceLine']> | null>(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;

    const chart = createChart(el, {
      layout: {
        background: { type: ColorType.Solid, color: '#0b1220' },
        textColor: '#cbd5e1',
      },
      grid: {
        vertLines: { color: 'rgba(148,163,184,0.09)' },
        horzLines: { color: 'rgba(148,163,184,0.09)' },
      },
      crosshair: { mode: CrosshairMode.Normal },
      rightPriceScale: { borderColor: 'rgba(148,163,184,0.15)' },
      timeScale: { borderColor: 'rgba(148,163,184,0.15)', timeVisible: true, secondsVisible: false },
      width: el.clientWidth,
      height: 420,
    });
    chartRef.current = chart;

    const candles = chart.addCandlestickSeries({
      upColor: '#10b981',
      downColor: '#f43f5e',
      borderVisible: false,
      wickUpColor: '#10b981',
      wickDownColor: '#f43f5e',
    });
    candleRef.current = candles;

    const p50 = chart.addLineSeries({ color: '#38bdf8', lineWidth: 2 });
    const upper = chart.addLineSeries({ color: 'rgba(56,189,248,0.35)', lineWidth: 1 });
    const lower = chart.addLineSeries({ color: 'rgba(56,189,248,0.35)', lineWidth: 1 });
    p50Ref.current = p50;
    bandUpperRef.current = upper;
    bandLowerRef.current = lower;

    const ro = new ResizeObserver(() => {
      chart.applyOptions({ width: el.clientWidth });
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      chart.remove();
      chartRef.current = null;
      candleRef.current = null;
      p50Ref.current = null;
      bandUpperRef.current = null;
      bandLowerRef.current = null;
      vwapLineRef.current = null;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const base = (import.meta.env.VITE_INTEL_API_URL as string | undefined)?.replace(/\/$/, '') ?? '';
      const url = `${base || ''}/api/v1/candles/${encodeURIComponent(symbol)}`;
      const res = await fetch(url);
      if (!res.ok || cancelled) return;
      const data = await res.json();
      const rows = (data.candles || []) as {
        time: number;
        open: number;
        high: number;
        low: number;
        close: number;
      }[];
      const cand: Candle[] = rows.map((r) => ({
        time: r.time as UTCTimestamp,
        open: r.open,
        high: r.high,
        low: r.low,
        close: r.close,
      }));
      candleRef.current?.setData(cand);
      chartRef.current?.timeScale().fitContent();
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [symbol]);

  useEffect(() => {
    const candles = candleRef.current;
    const p50 = p50Ref.current;
    const upper = bandUpperRef.current;
    const lower = bandLowerRef.current;
    const chart = chartRef.current;
    if (!snapshot || !candles || !p50 || !upper || !lower || !chart) return;

    const lastTime = snapshot.candle.time as UTCTimestamp;
    const intervalSec = 60;

    const line50 = snapshot.projection.paths.map((p) => ({
      time: (lastTime + p.time * intervalSec) as UTCTimestamp,
      value: p.p50,
    }));
    const lineHi = snapshot.projection.paths.map((p) => ({
      time: (lastTime + p.time * intervalSec) as UTCTimestamp,
      value: p.p90,
    }));
    const lineLo = snapshot.projection.paths.map((p) => ({
      time: (lastTime + p.time * intervalSec) as UTCTimestamp,
      value: p.p10,
    }));

    p50.setData(line50);
    upper.setData(lineHi);
    lower.setData(lineLo);

    const mk = clsMarker(snapshot.classification);
    candles.setMarkers([
      {
        time: lastTime,
        position: mk.position,
        color: mk.color,
        shape: mk.shape,
        text: mk.text,
      },
    ]);

    if (vwapLineRef.current) {
      candles.removePriceLine(vwapLineRef.current);
      vwapLineRef.current = null;
    }
    if (snapshot.indicators.vwap != null) {
      vwapLineRef.current = candles.createPriceLine({
        price: snapshot.indicators.vwap,
        color: 'rgba(250,204,21,0.75)',
        lineWidth: 1,
        lineStyle: 2,
        axisLabelVisible: true,
        title: 'VWAP',
      });
    }
  }, [snapshot]);

  return <div ref={wrapRef} className="w-full overflow-hidden rounded-xl border border-slate-800 bg-slate-950/40" />;
}
