import { calcVWAP } from '../services/analysis/features.js';
import {
  bollingerBands,
  emaSeries,
  macdSeries,
  rsiSeries,
  volumeSmaSeries,
} from '../utils/indicators.js';

function lastFinite(arr) {
  for (let i = arr.length - 1; i >= 0; i--) {
    const v = arr[i];
    if (v != null && Number.isFinite(v)) return v;
  }
  return null;
}

function clamp(n, lo, hi) {
  return Math.max(lo, Math.min(hi, n));
}

/**
 * Per-bar composite in [-100, 100]: VWAP, EMA9/20 trend, RSI stretch, MACD hist, BB %B, volume vs SMA.
 */
function compositeScoreAt(i, ctx) {
  const {
    close,
    vwap,
    ema9,
    ema20,
    rsi,
    macdHist,
    bbMid,
    bbUpper,
    bbLower,
    vol,
    volSma,
  } = ctx;

  let s = 0;
  const wVwap = 22;
  const wEma = 22;
  const wRsi = 14;
  const wMacd = 16;
  const wBb = 14;
  const wVol = 12;

  if (vwap[i] != null && close[i] != null) {
    const d = (close[i] - vwap[i]) / vwap[i];
    s += wVwap * clamp(d * 120, -1, 1);
  }
  if (ema9[i] != null && ema20[i] != null && ema20[i]) {
    const d = (ema9[i] - ema20[i]) / ema20[i];
    s += wEma * clamp(d * 200, -1, 1);
  }
  if (rsi[i] != null) {
    const x = (rsi[i] - 50) / 50;
    s += wRsi * clamp(x, -1, 1);
  }
  if (macdHist[i] != null && close[i]) {
    const norm = macdHist[i] / close[i];
    s += wMacd * clamp(norm * 400, -1, 1);
  }
  if (bbUpper[i] != null && bbLower[i] != null && bbUpper[i] !== bbLower[i] && close[i] != null) {
    const pctB = (close[i] - bbLower[i]) / (bbUpper[i] - bbLower[i]);
    s += wBb * clamp((pctB - 0.5) * 2, -1, 1);
  }
  if (volSma[i] != null && volSma[i] > 0 && vol[i] != null) {
    const r = vol[i] / volSma[i];
    const z = r > 1 ? clamp((r - 1) / 2, 0, 1) : -clamp((1 - r), 0, 0.5);
    s += wVol * z;
  }

  return clamp(s, -100, 100);
}

function labelFromScore(score) {
  if (score >= 45) return { label: 'Strong bullish', color: 'bull-strong' };
  if (score >= 18) return { label: 'Bullish', color: 'bull' };
  if (score <= -45) return { label: 'Strong bearish', color: 'bear-strong' };
  if (score <= -18) return { label: 'Bearish', color: 'bear' };
  return { label: 'Neutral', color: 'neutral' };
}

/** Map OHLCV candles to Lightweight Charts-friendly series + composite. */
export function buildIntradayIndicatorBundle(candles) {
  if (!candles?.length) {
    return {
      series: { vwap: [], ema9: [], ema20: [], rsi: [], macd: {}, bb: {}, volumeSma: [] },
      composite: { scores: [], last: null, label: '—', color: 'neutral' },
    };
  }
  const sorted = [...candles].sort((a, b) => a.time - b.time);
  const closes = sorted.map((c) => c.close);
  const vols = sorted.map((c) => c.volume ?? 0);
  const vwap = calcVWAP(sorted);
  const ema9 = emaSeries(closes, 9);
  const ema20 = emaSeries(closes, 20);
  const rsi = rsiSeries(closes, 14);
  const macd = macdSeries(closes, 12, 26, 9);
  const bb = bollingerBands(closes, 20, 2);
  const volSma = volumeSmaSeries(vols, 20);

  const scores = sorted.map((_, i) =>
    compositeScoreAt(i, {
      close: closes,
      vwap,
      ema9,
      ema20,
      rsi,
      macdHist: macd.histogram,
      bbMid: bb.mid,
      bbUpper: bb.upper,
      bbLower: bb.lower,
      vol: vols,
      volSma,
    })
  );
  const lastScore = lastFinite(scores) ?? 0;
  const meta = labelFromScore(lastScore);

  const toPoints = (arr) =>
    sorted
      .map((c, i) => (arr[i] == null ? null : { time: c.time, value: arr[i] }))
      .filter(Boolean);

  return {
    series: {
      vwap: toPoints(vwap),
      ema9: toPoints(ema9),
      ema20: toPoints(ema20),
      rsi: toPoints(rsi),
      macd: {
        line: toPoints(macd.macdLine),
        signal: toPoints(macd.signalLine),
        hist: sorted
          .map((c, i) =>
            macd.histogram[i] == null ? null : { time: c.time, value: macd.histogram[i], color: undefined }
          )
          .filter(Boolean),
      },
      bb: {
        upper: toPoints(bb.upper),
        mid: toPoints(bb.mid),
        lower: toPoints(bb.lower),
      },
      volumeSma: toPoints(volSma),
    },
    composite: {
      scores: toPoints(scores),
      last: lastScore,
      label: meta.label,
      color: meta.color,
    },
  };
}
