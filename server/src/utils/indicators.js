/** Technical indicators from close prices. */

export function emaSeries(values, period) {
  const k = 2 / (period + 1);
  const out = new Array(values.length).fill(null);
  let emaPrev = null;
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (v == null || Number.isNaN(v)) {
      out[i] = null;
      continue;
    }
    if (emaPrev === null) {
      if (i >= period - 1) {
        let sum = 0;
        let ok = true;
        for (let j = 0; j < period; j++) {
          const x = values[i - period + 1 + j];
          if (x == null || Number.isNaN(x)) {
            ok = false;
            break;
          }
          sum += x;
        }
        if (ok) {
          emaPrev = sum / period;
          out[i] = emaPrev;
        }
      }
    } else {
      emaPrev = v * k + emaPrev * (1 - k);
      out[i] = emaPrev;
    }
  }
  return out;
}

export function rsiSeries(closes, period = 14) {
  const out = new Array(closes.length).fill(null);
  if (closes.length < period + 1) return out;

  let gains = 0;
  let losses = 0;
  for (let i = 1; i <= period; i++) {
    const ch = closes[i] - closes[i - 1];
    if (ch >= 0) gains += ch;
    else losses -= ch;
  }
  let avgGain = gains / period;
  let avgLoss = losses / period;

  const pushRsi = (idx) => {
    if (avgLoss === 0) out[idx] = 100;
    else {
      const rs = avgGain / avgLoss;
      out[idx] = 100 - 100 / (1 + rs);
    }
  };
  pushRsi(period);

  for (let i = period + 1; i < closes.length; i++) {
    const ch = closes[i] - closes[i - 1];
    const g = ch > 0 ? ch : 0;
    const l = ch < 0 ? -ch : 0;
    avgGain = (avgGain * (period - 1) + g) / period;
    avgLoss = (avgLoss * (period - 1) + l) / period;
    pushRsi(i);
  }
  return out;
}

export function smaSeries(values, period) {
  const out = new Array(values.length).fill(null);
  for (let i = 0; i < values.length; i++) {
    if (i < period - 1) continue;
    let sum = 0;
    let ok = true;
    for (let j = 0; j < period; j++) {
      const x = values[i - period + 1 + j];
      if (x == null || Number.isNaN(x)) {
        ok = false;
        break;
      }
      sum += x;
    }
    if (ok) out[i] = sum / period;
  }
  return out;
}

export function bollingerBands(closes, period = 20, mult = 2) {
  const mid = smaSeries(closes, period);
  const upper = new Array(closes.length).fill(null);
  const lower = new Array(closes.length).fill(null);
  for (let i = period - 1; i < closes.length; i++) {
    const slice = [];
    for (let j = 0; j < period; j++) {
      const x = closes[i - period + 1 + j];
      if (x == null || Number.isNaN(x)) {
        slice.length = 0;
        break;
      }
      slice.push(x);
    }
    if (slice.length !== period || mid[i] == null) continue;
    const m = mid[i];
    const variance = slice.reduce((a, x) => a + (x - m) * (x - m), 0) / period;
    const sd = Math.sqrt(variance);
    upper[i] = m + mult * sd;
    lower[i] = m - mult * sd;
  }
  return { mid, upper, lower };
}

export function volumeSmaSeries(volumes, period = 20) {
  return smaSeries(volumes.map((v) => (v == null ? null : Number(v))), period);
}

export function macdSeries(closes, fast = 12, slow = 26, signalPeriod = 9) {
  const emaFast = emaSeries(closes, fast);
  const emaSlow = emaSeries(closes, slow);
  const macdLine = closes.map((_, i) => {
    const f = emaFast[i];
    const sl = emaSlow[i];
    if (f == null || sl == null) return null;
    return f - sl;
  });
  const pairs = macdLine.map((m, i) => ({ m, i })).filter((x) => x.m != null);
  const dense = pairs.map((x) => x.m);
  const sigDense = emaSeries(dense, signalPeriod);
  const signalLine = new Array(closes.length).fill(null);
  pairs.forEach((p, j) => {
    signalLine[p.i] = sigDense[j];
  });
  const histogram = macdLine.map((m, i) =>
    m != null && signalLine[i] != null ? m - signalLine[i] : null
  );
  return { macdLine, signalLine, histogram };
}
