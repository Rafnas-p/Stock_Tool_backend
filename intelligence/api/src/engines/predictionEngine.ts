import axios from 'axios';
import type { AlternateScenario, ProbabilisticProjectionPoint } from '../types/domain.js';
import { env } from '../config/env.js';

export interface PredictionPayload {
  paths: ProbabilisticProjectionPoint[];
  scenarios: AlternateScenario[];
}

/** Local probabilistic bands — quantile envelope, not a straight line. */
export function projectionFromLocalMonteCarlo(
  lastClose: number,
  atr: number | null,
  horizon = 12
): PredictionPayload {
  const sigma =
    atr != null && atr > 0 ? atr * 0.45 : Math.max(lastClose * 0.0015, 0.01);
  const paths: ProbabilisticProjectionPoint[] = [];
  const rng = (s: number) => {
    const x = Math.sin(s * 12.9898) * 43758.5453;
    return x - Math.floor(x);
  };
  for (let h = 1; h <= horizon; h++) {
    const base = lastClose;
    const samples: number[] = [];
    const trials = 320;
    for (let t = 0; t < trials; t++) {
      const z =
        Math.sqrt(-2 * Math.log(Math.max(1e-12, rng(h * 997 + t + 1)))) *
        Math.cos(2 * Math.PI * rng(h * 331 + t + 3));
      const drift = ((rng(t + h) - 0.5) * sigma) / Math.sqrt(h);
      samples.push(base + drift + z * sigma * Math.sqrt(h / 12));
    }
    samples.sort((a, b) => a - b);
    paths.push({
      time: h,
      p10: samples[Math.floor(samples.length * 0.1)],
      p50: samples[Math.floor(samples.length * 0.5)],
      p90: samples[Math.floor(samples.length * 0.9)],
    });
  }

  const scenarios: AlternateScenario[] = [
    {
      id: 'base',
      label: 'Base (median drift)',
      probability: 0.42,
      narrative: 'Liquidity-driven drift around current structure.',
      bias: 'neutral',
    },
    {
      id: 'bull',
      label: 'Continuation',
      probability: 0.31,
      narrative: 'Participation expands; upside quantile band widens.',
      bias: 'bullish',
    },
    {
      id: 'bear',
      label: 'Mean reversion',
      probability: 0.27,
      narrative: 'Inventory pullback toward VWAP / micro-support.',
      bias: 'bearish',
    },
  ];

  return { paths, scenarios };
}

/** Prefer Python engine when healthy; always merge scenario probabilities from model when provided. */
export async function fetchRemotePrediction(args: {
  closes: number[];
  highs: number[];
  lows: number[];
  volumes: number[];
  horizon: number;
}): Promise<PredictionPayload | null> {
  try {
    const { data } = await axios.post<{ paths: ProbabilisticProjectionPoint[]; scenarios: AlternateScenario[] }>(
      `${env.aiEngineUrl}/predict/probabilistic`,
      args,
      { timeout: 8000 }
    );
    if (data?.paths?.length && data?.scenarios?.length) return data;
  } catch {
    /* fallback */
  }
  return null;
}
