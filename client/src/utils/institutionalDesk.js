/**
 * Build institutional desk object from analysis payload + live bundle.
 * Client-side only — consumed by AiIntelligence component.
 */

/** Extract nearest level price from swing level arrays [{ time, price }] */
function nearestLevel(levelArr, currentPrice) {
  if (!Array.isArray(levelArr) || !levelArr.length) return null;
  if (currentPrice == null) return levelArr[0]?.price ?? null;
  let best = null;
  let bestDist = Infinity;
  for (const lv of levelArr) {
    const d = Math.abs(lv.price - currentPrice);
    if (d < bestDist) { bestDist = d; best = lv.price; }
  }
  return best;
}

export function buildInstitutionalDesk(analysis, bundle, currentPrice) {
  if (!analysis) return null;

  const { probabilities, strategy, levels, risk, insights, quant, holdingTime, tradingZones } = analysis;
  const ind = bundle?.indicators;
  const candles = bundle?.candles || [];
  const closes = candles.map((c) => c.close);
  const lastClose = closes.at(-1) ?? currentPrice;

  // Resolve support/resistance (arrays of { time, price }) to nearest price
  const supportPrice = nearestLevel(levels?.support, lastClose);
  const resistancePrice = nearestLevel(levels?.resistance, lastClose);

  // RSI & volume-z from live bundle
  const rsiLast = ind?.rsi ? [...ind.rsi].reverse().find((v) => v != null) ?? null : null;
  const volumeZ = risk?.metrics?.volumeZ ?? null;

  // --- Decision logic ---
  const bullP = probabilities?.bullish ?? 0.33;
  const bearP = probabilities?.bearish ?? 0.33;
  const sideP = probabilities?.sideways ?? 0.34;
  const topStrategy = strategy?.strategies?.[0];
  const score = topStrategy?.score ?? 0;
  const agreement = strategy?.agreement ?? 0.5;
  const riskBucket = risk?.bucket ?? 'MEDIUM';

  let decision = 'NO TRADE';
  if (riskBucket === 'HIGH' && agreement < 0.5) {
    decision = 'NO TRADE';
  } else if (bullP >= 0.55 && score > 10 && agreement >= 0.6) {
    decision = bullP >= 0.7 ? 'STRONG BUY' : 'BUY';
  } else if (bearP >= 0.55 && score < -10 && agreement >= 0.6) {
    decision = bearP >= 0.7 ? 'STRONG SELL' : 'SELL';
  } else if (quant?.signal === 'REVERSAL ALERT') {
    decision = 'REVERSAL ALERT';
  } else if (sideP >= 0.45) {
    decision = 'NO TRADE';
  } else if (score > 5) {
    decision = 'BUY';
  } else if (score < -5) {
    decision = 'SELL';
  }

  // Conviction (0-1)
  const rawConviction = agreement * (1 - sideP) * (riskBucket === 'HIGH' ? 0.5 : riskBucket === 'MEDIUM' ? 0.75 : 1);
  const conviction01 = Math.min(1, Math.max(0, rawConviction));

  // Market state
  const marketState = quant?.state || (sideP >= 0.45 ? 'Choppy / Range' : bullP > bearP ? 'Bullish Structure' : 'Bearish Structure');

  // Momentum
  const momentum = rsiLast != null
    ? (rsiLast > 65 ? 'Bullish momentum' : rsiLast < 35 ? 'Bearish momentum' : 'Neutral momentum')
    : 'Momentum n/a';

  // Opportunity
  const opportunity = decision === 'NO TRADE'
    ? 'No clear edge — wait for structure'
    : `${decision} setup near ${levels?.vwap?.toFixed(2) ?? 'VWAP'}`;

  // Live context
  const liveContext = { rsi: rsiLast, volumeZ };

  // Prediction framing
  const predictionFraming = {
    detail: analysis.expectedMovement?.model?.detail || 'Probabilistic scenario distribution — not a point forecast.',
  };

  // Scenarios
  const scenarios = [
    { label: 'Bullish continuation', pct: Math.round(bullP * 100) },
    { label: 'Bearish breakdown', pct: Math.round(bearP * 100) },
    { label: 'Sideways / chop', pct: Math.round(sideP * 100) },
  ];

  // Buy / sell zones from tradingZones
  const buyZones = (tradingZones?.buy || []).map((z) => ({
    label: z.label || 'Support zone',
    range: [z.price * 0.998, z.price * 1.002],
    strength: z.strength || 'Moderate',
  }));
  const sellZones = (tradingZones?.sell || []).map((z) => ({
    label: z.label || 'Resistance zone',
    range: [z.price * 0.998, z.price * 1.002],
    strength: z.strength || 'Moderate',
  }));

  // Price evaluation
  const vwap = levels?.vwap;
  const distFromVwap = vwap && lastClose ? ((lastClose - vwap) / vwap * 100).toFixed(2) : null;
  const priceEvaluation = [];
  if (distFromVwap != null) {
    priceEvaluation.push(`Price is ${distFromVwap}% from VWAP (${vwap?.toFixed(2)})`);
  }
  if (supportPrice != null) priceEvaluation.push(`Nearest support: ${supportPrice.toFixed(2)}`);
  if (resistancePrice != null) priceEvaluation.push(`Nearest resistance: ${resistancePrice.toFixed(2)}`);
  if (risk?.metrics?.atrPct != null) priceEvaluation.push(`ATR% = ${risk.metrics.atrPct.toFixed(2)}% — ${risk.metrics.atrPct > 2 ? 'high' : risk.metrics.atrPct > 1 ? 'moderate' : 'low'} volatility`);
  if (!priceEvaluation.length) priceEvaluation.push('Insufficient structure data for evaluation.');

  // Entry guidance
  const entryGuidance = [];
  if (decision === 'BUY') {
    entryGuidance.push('Wait for pullback to VWAP or support before entry.');
    entryGuidance.push('Confirm with volume expansion above average.');
    if (rsiLast != null && rsiLast > 70) entryGuidance.push('⚠ RSI overbought — reduce size or wait.');
  } else if (decision === 'SELL' || decision === 'STRONG SELL') {
    entryGuidance.push('Enter on rejection from resistance or VWAP.');
    entryGuidance.push('Confirm with bearish volume divergence.');
  } else {
    entryGuidance.push('No clear edge — stay flat or reduce exposure.');
    entryGuidance.push('Wait for structure break + retest for entry.');
  }

  // Stop zone
  const atr = risk?.metrics?.atr ?? 0;
  let stopZone = null;
  if (atr > 0 && lastClose) {
    const stopMult = 1.5;
    if (decision.includes('BUY')) {
      stopZone = {
        lower: lastClose - atr * stopMult,
        upper: lastClose - atr * 0.8,
        center: lastClose - atr * 1.15,
        note: `ATR-based stop: ${atr.toFixed(2)} × 1.5 below entry. Invalidation below ${supportPrice?.toFixed(2) ?? 'support'}.`,
      };
    } else if (decision.includes('SELL')) {
      stopZone = {
        lower: lastClose + atr * 0.8,
        upper: lastClose + atr * stopMult,
        center: lastClose + atr * 1.15,
        note: `ATR-based stop: ${atr.toFixed(2)} × 1.5 above entry. Invalidation above ${resistancePrice?.toFixed(2) ?? 'resistance'}.`,
      };
    }
  }

  // Targets
  const targets = [];
  if (atr > 0 && lastClose) {
    if (decision.includes('BUY')) {
      targets.push({ label: 'T1', price: lastClose + atr * 1.0 });
      targets.push({ label: 'T2', price: lastClose + atr * 2.0 });
      targets.push({ label: 'T3', price: lastClose + atr * 3.0 });
    } else if (decision.includes('SELL')) {
      targets.push({ label: 'T1', price: lastClose - atr * 1.0 });
      targets.push({ label: 'T2', price: lastClose - atr * 2.0 });
      targets.push({ label: 'T3', price: lastClose - atr * 3.0 });
    }
  }
  if (resistancePrice != null && decision.includes('BUY')) targets.push({ label: 'Resistance', price: resistancePrice });
  if (supportPrice != null && decision.includes('SELL')) targets.push({ label: 'Support', price: supportPrice });

  // Risk / reward
  let riskReward = { ratio: null, note: 'No trade setup — R:R not applicable.' };
  if (stopZone && targets.length > 0 && lastClose) {
    const riskAmt = Math.abs(lastClose - stopZone.center);
    const rewardAmt = Math.abs(targets[0].price - lastClose);
    if (riskAmt > 0) {
      const ratio = rewardAmt / riskAmt;
      riskReward = {
        ratio,
        note: ratio >= 2 ? 'Favorable R:R — trade meets minimum 2:1 threshold.' : ratio >= 1 ? 'Marginal R:R — consider waiting for better entry.' : 'Poor R:R — avoid this setup.',
      };
    }
  }

  // Psychology
  const psychology = insights?.dayExpectation
    || (sideP >= 0.45 ? 'Market in accumulation / distribution phase. Avoid directional conviction.' : bullP > bearP ? 'Bullish auction — buyers in control, look for dips.' : 'Bearish auction — sellers in control, fade rallies.');

  // Smart money
  const smartMoney = [];
  if (volumeZ != null) {
    smartMoney.push(volumeZ > 1.5 ? 'Volume spike detected — institutional activity likely.' : 'Volume normalized — no strong institutional footprint.');
  }
  if (vwap && lastClose) {
    smartMoney.push(lastClose > vwap ? 'Price above VWAP — institutional buying bias.' : 'Price below VWAP — institutional selling bias.');
  }
  if (!smartMoney.length) smartMoney.push('Insufficient flow data.');

  // Traps
  const traps = [];
  if (risk?.warnings?.some((w) => w.includes('trap') || w.includes('fake'))) traps.push('Potential fake breakout — volume spike without follow-through.');
  if (rsiLast != null && rsiLast > 75) traps.push('Extreme overbought — potential bull trap near highs.');
  if (rsiLast != null && rsiLast < 25) traps.push('Extreme oversold — potential bear trap near lows.');

  // Position advice
  const positionAdvice = [];
  if (decision === 'NO TRADE') {
    positionAdvice.push('Stay flat — no edge detected.');
    positionAdvice.push('Monitor for structure break + volume confirmation.');
  } else {
    positionAdvice.push(`Risk bucket: ${riskBucket} — ${riskBucket === 'HIGH' ? 'reduce position size by 50%' : riskBucket === 'MEDIUM' ? 'use 75% normal size' : 'standard sizing'}.`);
    if (targets.length > 1) positionAdvice.push('Scale out at T1 (50%), trail remainder to T2/T3.');
    if (stopZone) positionAdvice.push(`Hard stop at ${stopZone.center?.toFixed(2)} — no averaging down.`);
    positionAdvice.push('Review position after 30 min — if no movement, tighten or exit.');
  }

  return {
    decision,
    conviction01,
    marketState,
    momentum,
    opportunity,
    liveContext,
    predictionFraming,
    scenarios,
    buyZones,
    sellZones,
    priceEvaluation,
    entryGuidance,
    stopZone,
    targets,
    riskReward,
    psychology,
    smartMoney,
    traps,
    positionAdvice,
  };
}
