/**
 * GoldChart — Full-height XAUUSD chart with smart money overlays.
 *
 * KEY FIXES vs previous version:
 *  1. overlaySeriesRef tracks ALL added overlay series → removed before redraw
 *  2. priceLinesRef tracks ALL createPriceLine() → removed before redraw
 *  3. Lines limited to max 3 swing highs, 3 swing lows, 2 OBs each, 1 pullback
 *  4. Hover tooltip shows rich explanation when crosshair is near any level
 */
import { useEffect, useRef, useState, useCallback } from 'react';
import { createChart, CrosshairMode, LineStyle } from 'lightweight-charts';

const TIMEFRAMES = ['M1', 'M5', 'M15', 'M30', 'H1', 'H4', 'D1'];

// ─── Tooltip descriptions (rich trading context) ──────────────────────────
const LEVEL_DEFS = {
  swing_high: {
    label: '🔴 Swing High — Buy Stop Liquidity',
    color: '#EF4444',
    desc: 'Retail buy-stop orders cluster above this level. Smart money often drives price here to "sweep" this liquidity before reversing down. If price wicks above and closes back below → strong bearish signal.',
  },
  swing_low: {
    label: '🟢 Swing Low — Sell Stop Liquidity',
    color: '#22C55E',
    desc: 'Retail sell-stop orders cluster below this level. Institutions sweep below it to collect liquidity before pushing price higher. A wick below that closes above → bullish signal.',
  },
  bos_bull: {
    label: '🟢 BOS — Bullish Break of Structure',
    color: '#22C55E',
    desc: 'Price closed above the last swing high → bullish market structure confirmed (HH/HL pattern). Bias: LONG. Look for pullbacks to demand order blocks or swing lows for entries.',
  },
  bos_bear: {
    label: '🔴 BOS — Bearish Break of Structure',
    color: '#EF4444',
    desc: 'Price closed below the last swing low → bearish market structure confirmed (LL/LH pattern). Bias: SHORT. Look for rallies to supply order blocks or swing highs for entries.',
  },
  choch_bull: {
    label: '🟣 CHoCH — Bullish Change of Character',
    color: '#A78BFA',
    desc: 'First higher high after a downtrend — earliest sign that bearish structure may be ending. Not yet confirmed. Wait for a BOS to confirm before going long.',
  },
  choch_bear: {
    label: '🟠 CHoCH — Bearish Change of Character',
    color: '#F97316',
    desc: 'First lower low after an uptrend — earliest sign that bullish structure may be ending. Not yet confirmed. Wait for a BOS to confirm before going short.',
  },
  demand_ob: {
    label: '🟩 Demand Order Block (Institutional Buy Zone)',
    color: '#22C55E',
    desc: 'A bearish candle just before a strong bullish impulse — institutional buy orders were placed here. If price returns to this zone, expect buyers to defend it. HIGH-PROBABILITY LONG zone. Invalidated if price closes below the OB low.',
  },
  supply_ob: {
    label: '🟥 Supply Order Block (Institutional Sell Zone)',
    color: '#EF4444',
    desc: 'A bullish candle just before a strong bearish impulse — institutional sell orders were placed here. If price returns to this zone, expect sellers to defend it. HIGH-PROBABILITY SHORT zone. Invalidated if price closes above the OB high.',
  },
  pullback_50: {
    label: '🔵 Pullback Zone — 50% Retracement',
    color: '#60A5FA',
    desc: 'Midpoint of the last impulse move. Price often pauses or bounces here. The zone between 50% and 61.8% is called the "Golden Zone" — the highest probability area for continuation entries in the trend direction.',
  },
  pullback_618: {
    label: '🔵 Pullback Zone — 61.8% (Golden Ratio)',
    color: '#60A5FA',
    desc: 'The 61.8% Fibonacci retracement — the "golden ratio." This is the deepest pullback that typically holds before the trend continues. Combine with an order block or swing low for maximum confluence entry.',
  },
  sweep_bsl: {
    label: '🔥 SELL Entry (Buy-Side Liquidity Sweep)',
    color: '#F87171',
    desc: 'Price wicked above a previous Swing High (triggering buy stops) but closed below it. Look for strong downward momentum (CHoCH) and short pullbacks to order blocks.',
  },
  sweep_ssl: {
    label: '🔥 BUY Entry (Sell-Side Liquidity Sweep)',
    color: '#4ADE80',
    desc: 'Price wicked below a previous Swing Low (triggering sell stops) but closed above it. Look for strong upward momentum (CHoCH) and long pullbacks to order blocks.',
  },
};

// ─── Analysis Functions ───────────────────────────────────────────────────
function findSwings(candles, lookback = 5) {
  const highs = [], lows = [];
  for (let i = lookback; i < candles.length - lookback; i++) {
    const c = candles[i];
    let isH = true, isL = true;
    for (let j = i - lookback; j <= i + lookback; j++) {
      if (j === i) continue;
      if (candles[j].high >= c.high) isH = false;
      if (candles[j].low  <= c.low)  isL = false;
    }
    if (isH) highs.push({ time: c.time, price: c.high, idx: i });
    if (isL) lows.push({  time: c.time, price: c.low,  idx: i });
  }
  return { highs, lows };
}

function findStructureMarkers(candles, highs, lows) {
  const markers = [];
  for (let i = 1; i < candles.length; i++) {
    const c    = candles[i];
    const prev = candles[i - 1];
    const prevHighs = highs.filter(h => h.time < c.time);
    const prevLows  = lows.filter(l  => l.time < c.time);

    if (prevHighs.length) {
      const lastH = prevHighs[prevHighs.length - 1];
      if (prev.close <= lastH.price && c.close > lastH.price) {
        markers.push({ time: c.time, position: 'aboveBar', shape: 'arrowUp', color: '#22C55E', text: 'BOS ▲', size: 1 });
      }
    }
    if (prevLows.length) {
      const lastL = prevLows[prevLows.length - 1];
      if (prev.close >= lastL.price && c.close < lastL.price) {
        markers.push({ time: c.time, position: 'belowBar', shape: 'arrowDown', color: '#EF4444', text: 'BOS ▼', size: 1 });
      }
    }
  }
  // Keep only last 12 markers to avoid clutter
  return markers.slice(-12);
}

function findCHoCHMarkers(candles, highs, lows) {
  const markers = [];
  let trend = null, lastHIdx = -1, lastLIdx = -1;
  for (let i = 5; i < candles.length; i++) {
    const isH = highs.find(h => h.time === candles[i].time);
    const isL = lows.find(l  => l.time === candles[i].time);
    if (isH) {
      if (trend === 'down' && lastHIdx >= 0 && candles[i].high > candles[lastHIdx].high) {
        markers.push({ time: candles[i].time, position: 'aboveBar', shape: 'circle', color: '#A78BFA', text: 'CHoCH', size: 1 });
        trend = 'up';
      } else if (!trend) trend = 'up';
      lastHIdx = i;
    }
    if (isL) {
      if (trend === 'up' && lastLIdx >= 0 && candles[i].low < candles[lastLIdx].low) {
        markers.push({ time: candles[i].time, position: 'belowBar', shape: 'circle', color: '#F97316', text: 'CHoCH', size: 1 });
        trend = 'down';
      } else if (!trend) trend = 'down';
      lastLIdx = i;
    }
  }
  return markers.slice(-8);
}

function findSweeps(candles, highs, lows) {
  const events = [];
  for (let i = 10; i < candles.length; i++) {
    const c = candles[i];
    
    // Check for BSL Sweep (Short Setup) -> SELL Signal
    const recentHighs = highs.filter(h => h.time < c.time && c.time - h.time < 86400 * 5);
    if (recentHighs.length) {
      const targetH = recentHighs[recentHighs.length - 1];
      if (c.high > targetH.price && c.close < targetH.price && c.open < targetH.price) {
        if (c.high - targetH.price > 0.5) {
          const signal = { time: c.time, position: 'aboveBar', shape: 'arrowDown', color: '#F87171', text: 'SELL ▼', size: 2 };
          let target = null;
          // Find Exit Target (nearest previous low and classify as HL or LL)
          const pastLows = lows.filter(l => l.time < c.time);
          if (pastLows.length >= 2) {
            const lastL = pastLows[pastLows.length - 1];
            const type = lastL.price > pastLows[pastLows.length - 2].price ? 'HL' : 'LL';
            target = { time: lastL.time, position: 'belowBar', shape: 'circle', color: '#EAB308', text: `🎯 Exit (${type})`, size: 1 };
          }
          events.push({ signal, target });
        }
      }
    }
    
    // Check for SSL Sweep (Long Setup) -> BUY Signal
    const recentLows = lows.filter(l => l.time < c.time && c.time - l.time < 86400 * 5);
    if (recentLows.length) {
      const targetL = recentLows[recentLows.length - 1];
      if (c.low < targetL.price && c.close > targetL.price && c.open > targetL.price) {
        if (targetL.price - c.low > 0.5) {
          const signal = { time: c.time, position: 'belowBar', shape: 'arrowUp', color: '#4ADE80', text: 'BUY ▲', size: 2 };
          let target = null;
          // Find Exit Target (nearest previous high and classify as HH or LH)
          const pastHighs = highs.filter(h => h.time < c.time);
          if (pastHighs.length >= 2) {
            const lastH = pastHighs[pastHighs.length - 1];
            const type = lastH.price > pastHighs[pastHighs.length - 2].price ? 'HH' : 'LH';
            target = { time: lastH.time, position: 'aboveBar', shape: 'circle', color: '#EAB308', text: `🎯 Exit (${type})`, size: 1 };
          }
          events.push({ signal, target });
        }
      }
    }
  }
  
  const finalMarkers = [];
  events.slice(-6).forEach(e => {
    finalMarkers.push(e.signal);
    if (e.target) finalMarkers.push(e.target);
  });
  return finalMarkers;
}

function findOrderBlocks(candles) {
  const demand = [], supply = [];
  for (let i = 5; i < candles.length - 3; i++) {
    const c = candles[i];
    if (c.close < c.open) { // bearish candle
      const impulse = candles.slice(i + 1, i + 4);
      const strongUp = impulse.filter(x => x.close > x.open && (x.close - x.open) > (c.open - c.close) * 0.4);
      if (strongUp.length >= 2) demand.push({ time: c.time, high: c.open, low: c.low });
    }
    if (c.close > c.open) { // bullish candle
      const impulse = candles.slice(i + 1, i + 4);
      const strongDn = impulse.filter(x => x.close < x.open && (x.open - x.close) > (c.close - c.open) * 0.4);
      if (strongDn.length >= 2) supply.push({ time: c.time, high: c.high, low: c.close });
    }
  }
  return { demand: demand.slice(-2), supply: supply.slice(-2) }; // MAX 2 each
}

function findPullback(candles, highs, lows) {
  if (candles.length < 20 || highs.length < 1 || lows.length < 1) return null;
  const lastH = highs[highs.length - 1];
  const lastL = lows[lows.length - 1];
  const range = Math.abs(lastH.price - lastL.price);
  if (range < 1) return null;
  const isBull = lastL.time < lastH.time;
  return isBull
    ? { type: 'bull', p50: lastL.price + range * 0.5, p618: lastL.price + range * 0.618, endTime: candles[candles.length - 1].time, startTime: lastH.time }
    : { type: 'bear', p50: lastH.price - range * 0.5, p618: lastH.price - range * 0.618, endTime: candles[candles.length - 1].time, startTime: lastL.time };
}

// ─── Main Component ───────────────────────────────────────────────────────
export default function GoldChart() {
  const chartRef            = useRef(null);  // DOM div
  const chartObj            = useRef(null);  // LW chart instance
  const seriesRef           = useRef(null);  // candlestick series
  const overlayRefs         = useRef([]);    // overlay line series (cleaned up each draw)
  const priceLineRef        = useRef([]);    // createPriceLine() refs (cleaned up each draw)
  const priceLvlsRef        = useRef([]);    // { price, label, desc, color } for tooltip
  const tooltipRef          = useRef(null);  // tooltip DOM div
  const ohlcRef             = useRef(null);  // direct DOM container for OHLC to avoid React re-renders
  const isMounted           = useRef(true);
  const isInitialOrTfChange = useRef(true);

  const [tf, setTf]           = useState('H1');
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState(null);

  // ── Cleanup helpers ──────────────────────────────────────────────────────
  function clearOverlays() {
    if (!chartObj.current) return;
    overlayRefs.current.forEach(s => { try { chartObj.current.removeSeries(s); } catch (_) {} });
    overlayRefs.current = [];
    priceLineRef.current.forEach(pl => { try { seriesRef.current.removePriceLine(pl); } catch (_) {} });
    priceLineRef.current = [];
    priceLvlsRef.current = [];
  }

  function addPriceLine(cfg, levelMeta) {
    const pl = seriesRef.current.createPriceLine(cfg);
    priceLineRef.current.push(pl);
    if (levelMeta) priceLvlsRef.current.push({ price: cfg.price, ...levelMeta });
    return pl;
  }

  function addOverlaySeries(cfg, data) {
    const s = chartObj.current.addLineSeries(cfg);
    s.setData(data);
    overlayRefs.current.push(s);
    return s;
  }

  // ── Draw overlays on candles ──────────────────────────────────────────────
  const drawOverlays = useCallback((candles) => {
    if (!chartObj.current || !seriesRef.current) return;

    // 1. CLEAR everything from previous draw
    clearOverlays();

    const endTime = candles[candles.length - 1].time;
    const lb = tf === 'M1' ? 3 : tf === 'M5' ? 4 : 5;
    const { highs, lows } = findSwings(candles, lb);

    // 2. SWING HIGHS (last 3) — red dashed price lines
    highs.slice(-3).forEach(h => {
      addPriceLine({
        price: h.price,
        color: 'rgba(239,68,68,0.65)',
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: false,
        title: '',
      }, { ...LEVEL_DEFS.swing_high });
    });

    // 3. SWING LOWS (last 3) — green dashed price lines
    lows.slice(-3).forEach(l => {
      addPriceLine({
        price: l.price,
        color: 'rgba(34,197,94,0.65)',
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: false,
        title: '',
      }, { ...LEVEL_DEFS.swing_low });
    });

    // 4. BOS + CHoCH MARKERS
    const bosMarkers   = findStructureMarkers(candles, highs, lows);
    const chochMarkers = findCHoCHMarkers(candles, highs, lows);
    const sweepMarkers = findSweeps(candles, highs, lows);
    
    // Lightweight charts requires strictly sorted markers by time.
    // If there are multiple markers at the exact same time, we deduplicate them.
    // Entry signals and Exit targets take visual priority over basic structure markers.
    let allMarkersRaw = [...bosMarkers, ...chochMarkers, ...sweepMarkers].sort((a, b) => a.time - b.time);
    
    const timeMap = new Map();
    allMarkersRaw.forEach(m => {
      // If a BUY, SELL, or Exit exists, prioritize it for that candle
      const isImportant = m.text.includes('BUY') || m.text.includes('SELL') || m.text.includes('Exit');
      if (!timeMap.has(m.time) || isImportant) {
        timeMap.set(m.time, m);
      }
    });
    
    const allMarkers = Array.from(timeMap.values()).sort((a, b) => a.time - b.time);
    
    if (allMarkers.length) seriesRef.current.setMarkers(allMarkers);
    else seriesRef.current.setMarkers([]);

    // 5. ORDER BLOCKS (last 2 each) — colored band via 2 line series
    const { demand, supply } = findOrderBlocks(candles);
    demand.forEach(ob => {
      // top line
      addOverlaySeries({
        color: 'rgba(34,197,94,0.7)', lineWidth: 1, lineStyle: LineStyle.Solid,
        priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false,
      }, [{ time: ob.time, value: ob.high }, { time: endTime, value: ob.high }]);
      // bottom line
      addOverlaySeries({
        color: 'rgba(34,197,94,0.7)', lineWidth: 1, lineStyle: LineStyle.Solid,
        priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false,
      }, [{ time: ob.time, value: ob.low }, { time: endTime, value: ob.low }]);
      // Register midpoint for tooltip
      const mid = (ob.high + ob.low) / 2;
      priceLvlsRef.current.push({ price: mid, tolerance: (ob.high - ob.low) / 2 + 0.5, ...LEVEL_DEFS.demand_ob });
    });
    supply.forEach(ob => {
      addOverlaySeries({
        color: 'rgba(239,68,68,0.7)', lineWidth: 1, lineStyle: LineStyle.Solid,
        priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false,
      }, [{ time: ob.time, value: ob.high }, { time: endTime, value: ob.high }]);
      addOverlaySeries({
        color: 'rgba(239,68,68,0.7)', lineWidth: 1, lineStyle: LineStyle.Solid,
        priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false,
      }, [{ time: ob.time, value: ob.low }, { time: endTime, value: ob.low }]);
      const mid = (ob.high + ob.low) / 2;
      priceLvlsRef.current.push({ price: mid, tolerance: (ob.high - ob.low) / 2 + 0.5, ...LEVEL_DEFS.supply_ob });
    });

    // 6. PULLBACK ZONE (1 zone, 2 price lines)
    const pb = findPullback(candles, highs, lows);
    if (pb) {
      addPriceLine({
        price: pb.p50,
        color: 'rgba(96,165,250,0.7)',
        lineWidth: 1,
        lineStyle: LineStyle.SparseDotted,
        axisLabelVisible: false,
        title: '',
      }, { ...LEVEL_DEFS.pullback_50 });
      addPriceLine({
        price: pb.p618,
        color: 'rgba(96,165,250,0.7)',
        lineWidth: 1,
        lineStyle: LineStyle.SparseDotted,
        axisLabelVisible: false,
        title: '',
      }, { ...LEVEL_DEFS.pullback_618 });
    }

  }, [tf]);

  // ── Fetch + Render ────────────────────────────────────────────────────────
  const fetchAndRender = useCallback(async () => {
    if (!chartObj.current || !seriesRef.current) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/gold/candles?tf=${tf}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const { candles } = await res.json();
      if (!isMounted.current || !chartObj.current || !seriesRef.current) return;
      if (!candles?.length) throw new Error('No candle data received');
      seriesRef.current.setData(candles);
      drawOverlays(candles);
      if (isInitialOrTfChange.current) {
        chartObj.current.timeScale().fitContent();
        isInitialOrTfChange.current = false;
      }
    } catch (err) {
      if (isMounted.current) setError(err.message);
    } finally {
      if (isMounted.current) setLoading(false);
    }
  }, [tf, drawOverlays]);

  // ── Initialize chart ONCE ─────────────────────────────────────────────────
  useEffect(() => {
    isMounted.current = true;
    if (!chartRef.current) return;
    const chart = createChart(chartRef.current, {
      layout: {
        background:  { color: '#080B12' },
        textColor:   '#7A8EAA',
        fontFamily:  "'JetBrains Mono', monospace",
        fontSize:    11,
      },
      grid: {
        vertLines: { color: 'rgba(255,255,255,0.03)' },
        horzLines: { color: 'rgba(255,255,255,0.03)' },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: 'rgba(240,180,41,0.35)', width: 1, style: LineStyle.Dashed, labelBackgroundColor: '#1A2030' },
        horzLine: { color: 'rgba(240,180,41,0.35)', width: 1, style: LineStyle.Dashed, labelBackgroundColor: '#1A2030' },
      },
      rightPriceScale: { borderColor: 'rgba(240,180,41,0.12)', textColor: '#7A8EAA' },
      timeScale:        { borderColor: 'rgba(240,180,41,0.12)', textColor: '#7A8EAA', timeVisible: true, secondsVisible: false },
    });

    const candles = chart.addCandlestickSeries({
      upColor:         '#22C55E',
      downColor:       '#EF4444',
      borderUpColor:   '#22C55E',
      borderDownColor: '#EF4444',
      wickUpColor:     '#22C55E',
      wickDownColor:   '#EF4444',
    });

    chartObj.current  = chart;
    seriesRef.current = candles;

    // Crosshair → OHLC direct DOM update + tooltip (zero React re-render churn)
    chart.subscribeCrosshairMove(param => {
      // OHLC direct DOM update
      if (param.seriesData && ohlcRef.current) {
        const d = param.seriesData.get(candles);
        if (d) {
          const isUp = d.close >= d.open;
          ohlcRef.current.innerHTML = `
            <div class="tf-ohlc-item">O: <span>${d.open?.toFixed(2) ?? '—'}</span></div>
            <div class="tf-ohlc-item">H: <span style="color:var(--green)">${d.high?.toFixed(2) ?? '—'}</span></div>
            <div class="tf-ohlc-item">L: <span style="color:var(--red)">${d.low?.toFixed(2) ?? '—'}</span></div>
            <div class="tf-ohlc-item">C: <span style="color:${isUp ? 'var(--green)' : 'var(--red)'}">${d.close?.toFixed(2) ?? '—'}</span></div>
          `;
        }
      }

      // Tooltip
      const tip = tooltipRef.current;
      if (!tip || !param.point || param.point.x == null) {
        if (tip) tip.style.display = 'none';
        return;
      }

      const price = candles.coordinateToPrice(param.point.y);
      if (price == null) { tip.style.display = 'none'; return; }

      // Find nearest registered level
      const levels = priceLvlsRef.current;
      let best = null, bestDist = Infinity;
      levels.forEach(l => {
        const tol = l.tolerance ?? price * 0.0025; // 0.25% or custom
        const d = Math.abs(l.price - price);
        if (d < tol && d < bestDist) { best = l; bestDist = d; }
      });

      if (best) {
        // Position tooltip
        const containerW = chartRef.current?.offsetWidth || 800;
        let x = param.point.x + 14;
        let y = param.point.y - 70;
        if (x + 248 > containerW) x = param.point.x - 258;
        if (y < 0) y = param.point.y + 10;

        tip.style.display = 'block';
        tip.style.left    = x + 'px';
        tip.style.top     = y + 'px';
        tip.innerHTML = `
          <div class="tooltip-label" style="color:${best.color}">${best.label}</div>
          <div class="tooltip-desc">${best.desc}</div>
          <div class="tooltip-price">@ ${best.price.toFixed(2)}</div>
        `;
      } else {
        tip.style.display = 'none';
      }
    });

    // Resize observer
    const ro = new ResizeObserver(entries => {
      const { width, height } = entries[0].contentRect;
      if (width > 0 && height > 0) chart.resize(width, height);
    });
    ro.observe(chartRef.current);

    return () => {
      isMounted.current = false;
      ro.disconnect();
      chart.remove();
      chartObj.current = null;
      seriesRef.current = null;
    };
  }, []);

  // Fetch on TF change
  useEffect(() => {
    isInitialOrTfChange.current = true;
    fetchAndRender();
  }, [fetchAndRender]);

  // Auto-refresh every 30s with background pause
  useEffect(() => {
    const id = setInterval(() => {
      if (!document.hidden) fetchAndRender();
    }, 30000);

    const onVisible = () => {
      if (!document.hidden) fetchAndRender();
    };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [fetchAndRender]);

  return (
    <div className="chart-col">
      {/* Timeframe row */}
      <div className="tf-row">
        {TIMEFRAMES.map(t => (
          <button key={t} className={`tf-btn${tf === t ? ' active' : ''}`} onClick={() => setTf(t)}>{t}</button>
        ))}
        <div className="tf-ohlc" ref={ohlcRef} />
      </div>

      {/* Chart area */}
      <div className="chart-body">
        {loading && (
          <div className="chart-loading">
            <div className="chart-spinner" />
            <div className="chart-loading-txt">Loading XAUUSD {tf}…</div>
          </div>
        )}
        {error && !loading && (
          <div className="chart-loading" style={{ gap: 10 }}>
            <div style={{ fontSize: 28 }}>⚠️</div>
            <div style={{ color: 'var(--red)', fontSize: 12 }}>{error}</div>
            <button onClick={fetchAndRender} style={{ padding: '6px 14px', background: 'var(--gold)', color: '#000', border: 'none', borderRadius: 6, fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>Retry</button>
          </div>
        )}
        {/* Tooltip overlay */}
        <div className="chart-tooltip" ref={tooltipRef} />
        {/* Chart canvas */}
        <div ref={chartRef} className="chart-inner" />
      </div>

      {/* Legend */}
      <div className="chart-legend">
        <div className="leg-item"><div className="leg-line" style={{ background: 'rgba(34,197,94,0.7)', borderTop: '1px dashed rgba(34,197,94,0.7)' }} /><span>Swing Low (Liquidity)</span></div>
        <div className="leg-item"><div className="leg-line" style={{ background: 'rgba(239,68,68,0.7)', borderTop: '1px dashed rgba(239,68,68,0.7)' }} /><span>Swing High (Liquidity)</span></div>
        <div className="leg-item"><div className="leg-dot" style={{ background: '#22C55E' }} /><span>BOS ▲ Bullish</span></div>
        <div className="leg-item"><div className="leg-dot" style={{ background: '#EF4444' }} /><span>BOS ▼ Bearish</span></div>
        <div className="leg-item"><div className="leg-dot" style={{ background: '#A78BFA' }} /><span>CHoCH</span></div>
        <div className="leg-item"><div className="leg-dot" style={{ background: '#F87171', borderRadius: 0 }} /><span>SELL ▼ / BUY ▲</span></div>
        <div className="leg-item"><div className="leg-dot" style={{ background: '#EAB308', borderRadius: 10 }} /><span>🎯 Target (HH/LL)</span></div>
        <div className="leg-item"><div className="leg-rect" style={{ background: 'rgba(34,197,94,0.15)', border: '1px solid rgba(34,197,94,0.5)' }} /><span>Demand OB</span></div>
        <div className="leg-item"><div className="leg-rect" style={{ background: 'rgba(239,68,68,0.15)', border: '1px solid rgba(239,68,68,0.5)' }} /><span>Supply OB</span></div>
        <div className="leg-item"><div className="leg-line" style={{ background: '#60A5FA' }} /><span>Pullback 50–61.8%</span></div>
        <div style={{ marginLeft: 'auto', fontSize: 10, color: 'var(--txt-muted)', fontStyle: 'italic' }}>
          💡 Hover near any line for explanation
        </div>
      </div>
    </div>
  );
}
