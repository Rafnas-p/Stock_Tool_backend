"""Probabilistic intraday projection service — quantile bands, not straight-line forecasts."""

from __future__ import annotations

import math
from typing import Any

import numpy as np
import pandas as pd
from fastapi import FastAPI
from pydantic import BaseModel, Field

app = FastAPI(title="StockTool Intelligence AI Engine", version="1.0.0")


class PredictRequest(BaseModel):
    closes: list[float]
    highs: list[float]
    lows: list[float]
    volumes: list[float]
    horizon: int = Field(default=12, ge=1, le=96)


class Scenario(BaseModel):
    id: str
    label: str
    probability: float
    narrative: str
    bias: str


class PredictResponse(BaseModel):
    paths: list[dict[str, Any]]
    scenarios: list[Scenario]


class PredictShortSellRequest(BaseModel):
    closes: list[float]
    highs: list[float]
    lows: list[float]
    volumes: list[float]
    rsi: list[float] | None = None
    macd: list[float] | None = None
    vwap: list[float] | None = None


class ShortSellReason(BaseModel):
    code: str
    message: str


class PredictShortSellResponse(BaseModel):
    score: float
    is_perfect_time: bool
    reasons: list[ShortSellReason]


# ── Buy prediction models ──
class PredictBuyRequest(BaseModel):
    closes: list[float]
    highs: list[float]
    lows: list[float]
    volumes: list[float]
    rsi: list[float] | None = None
    macd: list[float] | None = None
    vwap: list[float] | None = None


class BuyReason(BaseModel):
    code: str
    message: str


class PredictBuyResponse(BaseModel):
    score: float
    is_perfect_time: bool
    reasons: list[BuyReason]


# ── Momentum prediction models ──
class PredictMomentumRequest(BaseModel):
    closes: list[float]
    highs: list[float]
    lows: list[float]
    volumes: list[float]


class PredictMomentumResponse(BaseModel):
    is_good_day: bool
    score: float
    verdict: str
    explanation: str



def _returns(series: pd.Series) -> pd.Series:
    return series.pct_change().replace([np.inf, -np.inf], np.nan).dropna()


@app.get("/health")
def health() -> dict[str, str]:
    return {"ok": "true", "service": "ai-engine"}


@app.post("/predict/probabilistic", response_model=PredictResponse)
def predict_probabilistic(body: PredictRequest) -> PredictResponse:
    closes = pd.Series(body.closes, dtype="float64")
    highs = pd.Series(body.highs, dtype="float64")
    lows = pd.Series(body.lows, dtype="float64")
    vols = pd.Series(body.volumes, dtype="float64")

    last = float(closes.iloc[-1])
    ret = _returns(closes)
    sigma = float(ret.std(ddof=0) or 0.0) * last
    if not math.isfinite(sigma) or sigma <= 0:
        hl = (highs - lows).rolling(14).mean().iloc[-1]
        sigma = float(hl if math.isfinite(hl) else last * 0.0015)

    rng = np.random.default_rng(int(abs(closes.iloc[-1]) * 1_000_000) % 2**32)
    paths: list[dict[str, Any]] = []
    for h in range(1, body.horizon + 1):
        samples: list[float] = []
        for _ in range(400):
            z = rng.normal()
            drift = rng.normal() * sigma * 0.08
            shock = z * sigma * math.sqrt(h / 12.0)
            samples.append(last + drift + shock)
        samples.sort()
        paths.append(
            {
                "time": h,
                "p10": float(samples[int(len(samples) * 0.1)]),
                "p50": float(samples[int(len(samples) * 0.5)]),
                "p90": float(samples[int(len(samples) * 0.9)]),
            }
        )

    rel_vol = float(vols.iloc[-1] / (vols.rolling(20).mean().iloc[-1] + 1e-9))

    scenarios = [
        Scenario(
            id="base",
            label="Liquidity drift",
            probability=0.41,
            narrative="Median path follows realized volatility with mild drift.",
            bias="neutral",
        ),
        Scenario(
            id="continuation",
            label="Trend continuation",
            probability=0.29 + min(0.08, rel_vol * 0.05),
            narrative="Higher participation widens upside quantile.",
            bias="bullish",
        ),
        Scenario(
            id="mean_revert",
            label="Mean reversion",
            probability=max(0.2, 0.3 - min(0.08, rel_vol * 0.05)),
            narrative="Inventory pullback toward intraday VWAP zone.",
            bias="bearish",
        ),
    ]

    ssum = sum(s.probability for s in scenarios)
    scenarios = [
        Scenario(
            id=s.id,
            label=s.label,
            probability=round(s.probability / ssum, 4),
            narrative=s.narrative,
            bias=s.bias,
        )
        for s in scenarios
    ]

    return PredictResponse(paths=paths, scenarios=scenarios)


@app.post("/predict/short-sell", response_model=PredictShortSellResponse)
def predict_short_sell(body: PredictShortSellRequest) -> PredictShortSellResponse:
    if not body.closes or len(body.closes) < 14:
        return PredictShortSellResponse(score=0, is_perfect_time=False, reasons=[])

    closes = pd.Series(body.closes, dtype="float64")
    vols = pd.Series(body.volumes, dtype="float64")
    
    last_close = float(closes.iloc[-1])
    last_vol = float(vols.iloc[-1])
    
    avg_vol = float(vols.rolling(14).mean().iloc[-1]) if len(vols) >= 14 else last_vol
    rel_vol = last_vol / (avg_vol + 1e-9)

    score = 0.0
    reasons = []

    # 1. RSI Exhaustion
    if body.rsi and len(body.rsi) > 0:
        last_rsi = body.rsi[-1]
        if last_rsi > 70:
            score += min(30.0, (last_rsi - 70) * 2)
            reasons.append(ShortSellReason(code="RSI_OVERBOUGHT", message=f"RSI is highly overbought at {last_rsi:.1f}, indicating momentum exhaustion."))
        elif last_rsi < 40:
            score -= 20.0 # Bad time to short if already oversold

    # 2. MACD Bearish Momentum
    if body.macd and len(body.macd) >= 2:
        last_macd = body.macd[-1]
        prev_macd = body.macd[-2]
        if last_macd < 0 and last_macd < prev_macd:
            score += 20.0
            reasons.append(ShortSellReason(code="MACD_BEARISH", message="MACD histogram is negative and expanding downwards."))
        elif last_macd > 0 and last_macd < prev_macd:
             score += 10.0
             reasons.append(ShortSellReason(code="MACD_CROSSING", message="MACD momentum is fading from the upside."))

    # 3. Price below VWAP
    if body.vwap and len(body.vwap) > 0:
        last_vwap = body.vwap[-1]
        if last_close < last_vwap:
            dist = (last_vwap - last_close) / last_vwap
            if dist < 0.02: # Just crossed below
                score += 30.0
                reasons.append(ShortSellReason(code="BELOW_VWAP", message="Price has just dropped below the Volume Weighted Average Price (VWAP), a key institutional resistance level."))

    # 4. Volume confirmation
    if rel_vol > 1.5 and len(closes) >= 2 and closes.iloc[-1] < closes.iloc[-2]:
        score += 20.0
        reasons.append(ShortSellReason(code="BEARISH_VOLUME", message=f"Selling volume is exceptionally high ({rel_vol:.1f}x average), confirming downward pressure."))

    score = min(100.0, max(0.0, score))
    is_perfect_time = score >= 75.0

    if not reasons and is_perfect_time:
        reasons.append(ShortSellReason(code="GENERAL_WEAKNESS", message="Overall market structure suggests high probability of downside."))

    return PredictShortSellResponse(
        score=score,
        is_perfect_time=is_perfect_time,
        reasons=reasons
    )


# ═══════════════════════════════════════════════════════════════════
# BUY PREDICTION
# ═══════════════════════════════════════════════════════════════════
@app.post("/predict/buy", response_model=PredictBuyResponse)
def predict_buy(body: PredictBuyRequest) -> PredictBuyResponse:
    if not body.closes or len(body.closes) < 14:
        return PredictBuyResponse(score=0, is_perfect_time=False, reasons=[])

    closes = pd.Series(body.closes, dtype="float64")
    vols = pd.Series(body.volumes, dtype="float64")

    last_close = float(closes.iloc[-1])
    last_vol = float(vols.iloc[-1])
    avg_vol = float(vols.rolling(14).mean().iloc[-1]) if len(vols) >= 14 else last_vol
    rel_vol = last_vol / (avg_vol + 1e-9)

    score = 0.0
    reasons: list[BuyReason] = []

    # 1. RSI Oversold bounce
    if body.rsi and len(body.rsi) > 0:
        last_rsi = body.rsi[-1]
        if last_rsi < 30:
            score += min(30.0, (30 - last_rsi) * 2)
            reasons.append(BuyReason(code="RSI_OVERSOLD", message=f"RSI is deeply oversold at {last_rsi:.1f}, a strong bounce signal."))
        elif last_rsi > 60:
            score -= 15.0  # Already extended upward

    # 2. MACD Bullish crossover
    if body.macd and len(body.macd) >= 2:
        last_macd = body.macd[-1]
        prev_macd = body.macd[-2]
        if last_macd > 0 and last_macd > prev_macd:
            score += 20.0
            reasons.append(BuyReason(code="MACD_BULLISH", message="MACD histogram is positive and expanding upwards."))
        elif last_macd < 0 and last_macd > prev_macd:
            score += 10.0
            reasons.append(BuyReason(code="MACD_RECOVERING", message="MACD is recovering from negative territory."))

    # 3. Price above VWAP
    if body.vwap and len(body.vwap) > 0:
        last_vwap = body.vwap[-1]
        if last_close > last_vwap:
            dist = (last_close - last_vwap) / last_vwap
            if dist < 0.02:  # Just crossed above
                score += 30.0
                reasons.append(BuyReason(code="ABOVE_VWAP", message="Price has just broken above the VWAP, signaling institutional buying interest."))

    # 4. Volume confirmation on up candle
    if rel_vol > 1.5 and len(closes) >= 2 and closes.iloc[-1] > closes.iloc[-2]:
        score += 20.0
        reasons.append(BuyReason(code="BULLISH_VOLUME", message=f"Buying volume is surging ({rel_vol:.1f}x average), confirming upward momentum."))

    score = min(100.0, max(0.0, score))
    is_perfect_time = score >= 75.0

    return PredictBuyResponse(score=score, is_perfect_time=is_perfect_time, reasons=reasons)


# ═══════════════════════════════════════════════════════════════════
# DAILY MOMENTUM — "Good Moment" or "Skip Today"
# ═══════════════════════════════════════════════════════════════════
@app.post("/predict/momentum", response_model=PredictMomentumResponse)
def predict_momentum(body: PredictMomentumRequest) -> PredictMomentumResponse:
    if not body.closes or len(body.closes) < 14:
        return PredictMomentumResponse(
            is_good_day=False, score=0, verdict="Insufficient Data",
            explanation="Not enough candle data to evaluate today's momentum."
        )

    closes = pd.Series(body.closes, dtype="float64")
    highs = pd.Series(body.highs, dtype="float64")
    lows = pd.Series(body.lows, dtype="float64")
    vols = pd.Series(body.volumes, dtype="float64")

    # ATR-based volatility expansion
    tr = pd.concat([
        highs - lows,
        (highs - closes.shift(1)).abs(),
        (lows - closes.shift(1)).abs()
    ], axis=1).max(axis=1)
    atr_14 = float(tr.rolling(14).mean().iloc[-1])
    atr_5 = float(tr.rolling(5).mean().iloc[-1])
    atr_ratio = atr_5 / (atr_14 + 1e-9)

    # Relative volume
    avg_vol = float(vols.rolling(14).mean().iloc[-1])
    rel_vol = float(vols.iloc[-1]) / (avg_vol + 1e-9)

    # Daily range expansion
    today_range = float(highs.iloc[-1] - lows.iloc[-1])
    avg_range = float((highs - lows).rolling(14).mean().iloc[-1])
    range_ratio = today_range / (avg_range + 1e-9)

    # Scoring
    score = 0.0
    if atr_ratio > 1.2:
        score += 30.0
    elif atr_ratio > 1.0:
        score += 15.0
    elif atr_ratio < 0.7:
        score -= 20.0

    if rel_vol > 1.4:
        score += 30.0
    elif rel_vol > 1.1:
        score += 15.0
    elif rel_vol < 0.6:
        score -= 20.0

    if range_ratio > 1.3:
        score += 20.0
    elif range_ratio < 0.6:
        score -= 15.0

    # Trend clarity bonus
    ret = _returns(closes)
    recent_ret = ret.iloc[-5:]
    direction_consistency = abs(float(recent_ret.mean())) / (float(recent_ret.std()) + 1e-9)
    if direction_consistency > 1.0:
        score += 20.0

    score = min(100.0, max(0.0, score))
    is_good = score >= 55.0

    if is_good:
        verdict = "Good Moment — Trade Today"
        parts = []
        if atr_ratio > 1.2:
            parts.append(f"Volatility is expanding ({atr_ratio:.1f}x normal ATR)")
        if rel_vol > 1.4:
            parts.append(f"Volume is surging at {rel_vol:.1f}x average")
        if range_ratio > 1.3:
            parts.append(f"Price range is wide ({range_ratio:.1f}x normal)")
        if direction_consistency > 1.0:
            parts.append("Price movement is directional, not choppy")
        explanation = ". ".join(parts) + "." if parts else "Market conditions are favorable for intraday trading today."
    else:
        verdict = "Skip Today — Low Opportunity"
        parts = []
        if atr_ratio < 0.8:
            parts.append(f"Volatility is compressed ({atr_ratio:.1f}x ATR — too quiet)")
        if rel_vol < 0.7:
            parts.append(f"Volume is weak at {rel_vol:.1f}x average")
        if range_ratio < 0.7:
            parts.append(f"Price range is narrow ({range_ratio:.1f}x normal)")
        explanation = ". ".join(parts) + "." if parts else "Market is choppy with no clear direction. Preserve capital and wait for a better setup."

    return PredictMomentumResponse(
        is_good_day=is_good, score=score, verdict=verdict, explanation=explanation
    )
