import { emaSeries, macdSeries, rsiSeries } from '../../utils/indicators.js';

export function toSeries(candles) {
  const closes = candles.map((c) => c.close);
  const highs = candles.map((c) => c.high);
  const lows = candles.map((c) => c.low);
  const volumes = candles.map((c) => c.volume ?? 0);
  return { closes, highs, lows, volumes };
}

export function calcVWAP(candles) {
  let pv = 0;
  let v = 0;
  const out = [];
  for (const c of candles) {
    const tp = (c.high + c.low + c.close) / 3;
    const vol = c.volume ?? 0;
    pv += tp * vol;
    v += vol;
    out.push(v ? pv / v : c.close);
  }
  return out;
}

export function calcReturns(closes) {
  const out = [];
  for (let i = 1; i < closes.length; i++) {
    const a = closes[i - 1];
    const b = closes[i];
    if (!a || !b) continue;
    out.push(Math.log(b / a));
  }
  return out;
}

export function stddev(values) {
  if (!values.length) return 0;
  const m = values.reduce((a, x) => a + x, 0) / values.length;
  const v = values.reduce((a, x) => a + (x - m) * (x - m), 0) / values.length;
  return Math.sqrt(v);
}

export function mean(values) {
  return values.length ? values.reduce((a, x) => a + x, 0) / values.length : 0;
}

export function calcATR(candles, period = 14) {
  const trs = [];
  for (let i = 1; i < candles.length; i++) {
    const prevClose = candles[i - 1].close;
    const h = candles[i].high;
    const l = candles[i].low;
    const tr = Math.max(h - l, Math.abs(h - prevClose), Math.abs(l - prevClose));
    trs.push(tr);
  }
  if (!trs.length) return { atr: 0, series: [] };
  // Wilder smoothing approximation using EMA on TR
  const atrSeries = emaSeries(trs, period);
  const last = [...atrSeries].reverse().find((x) => x != null) ?? mean(trs.slice(-period));
  return { atr: last || 0, series: atrSeries };
}

export function calcIndicators(candles) {
  const { closes } = toSeries(candles);
  const rsi = rsiSeries(closes, 14);
  const ema20 = emaSeries(closes, 20);
  const ema50 = emaSeries(closes, 50);
  const ema200 = emaSeries(closes, 200);
  const macd = macdSeries(closes, 12, 26, 9);
  return { rsi, ema20, ema50, ema200, macd };
}

export function detectVolumeSpikes(candles, lookback = 60) {
  const slice = candles.slice(-lookback);
  const vols = slice.map((c) => c.volume ?? 0);
  const mu = mean(vols);
  const sd = stddev(vols);
  const spikes = [];
  for (let i = 0; i < slice.length; i++) {
    const v = slice[i].volume ?? 0;
    if (sd > 0 && v > mu + 2 * sd) {
      spikes.push({ time: slice[i].time, volume: v, z: (v - mu) / sd });
    }
  }
  return { spikes, mean: mu, std: sd };
}

export function swingLevels(candles, window = 3) {
  const highs = [];
  const lows = [];
  for (let i = window; i < candles.length - window; i++) {
    const h = candles[i].high;
    const l = candles[i].low;
    let isHigh = true;
    let isLow = true;
    for (let j = i - window; j <= i + window; j++) {
      if (candles[j].high > h) isHigh = false;
      if (candles[j].low < l) isLow = false;
      if (!isHigh && !isLow) break;
    }
    if (isHigh) highs.push({ time: candles[i].time, price: h });
    if (isLow) lows.push({ time: candles[i].time, price: l });
  }
  // Deduplicate close prices (cluster)
  const cluster = (levels) => {
    const out = [];
    const eps = 0.003; // 0.3%
    for (const lv of levels.sort((a, b) => a.price - b.price)) {
      const last = out[out.length - 1];
      if (!last || Math.abs(lv.price - last.price) / last.price > eps) out.push(lv);
    }
    return out;
  };
  return {
    resistance: cluster(highs).slice(-6).reverse(),
    support: cluster(lows).slice(0, 6),
  };
}

