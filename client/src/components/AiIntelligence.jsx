import { memo, useMemo } from 'react';
import { Skeleton } from './Skeleton.jsx';
import { buildInstitutionalDesk } from '../utils/institutionalDesk.js';

/**
 * Institutional intraday intelligence desk — probability-first, capital-protection biased.
 * Enriched from `/analysis` + optional live `bundle` (indicators refresh with candles).
 */
export function AiIntelligence({ analysis, bundle, loading, currentPrice }) {
  const desk = useMemo(() => buildInstitutionalDesk(analysis, bundle ?? null, currentPrice), [analysis, bundle, currentPrice]);

  if (loading) {
    return (
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4">
          <Skeleton className="h-48 w-full rounded-2xl" />
          <Skeleton className="h-32 w-full rounded-2xl" />
        </div>
        <div className="lg:col-span-2">
          <Skeleton className="h-full min-h-[320px] w-full rounded-2xl" />
        </div>
      </div>
    );
  }

  if (!analysis || !desk) return null;

  const { insights, probabilities, risk, strategy, quant } = analysis;
  const pb = Math.round((probabilities?.bullish || 0) * 100);
  const pr = Math.round((probabilities?.bearish || 0) * 100);
  const ps = Math.round((probabilities?.sideways || 0) * 100);

  const decisionStyle = decisionTone(desk.decision);

  return (
    <div className="space-y-6">
      {/* Command row — final decision + regime context */}
      <div className="glass rounded-2xl border border-white/10 bg-gradient-to-br from-slate-900/90 via-slate-900/70 to-slate-950/90 p-5 shadow-2xl">
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div className="space-y-3">
            <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-groww-muted">
              Final AI decision
            </p>
            <div className="flex flex-wrap items-center gap-4">
              <span
                className={`rounded-xl border px-5 py-3 text-2xl font-black tracking-tight ${decisionStyle.chip}`}
              >
                {desk.decision.replace(/_/g, ' ')}
              </span>
              <div className="text-xs text-groww-muted">
                <span className="font-semibold text-slate-300">Conviction (probability-adjusted)</span>
                <div className="mt-2 h-2 w-44 overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-emerald-400 transition-all"
                    style={{ width: `${Math.round(desk.conviction01 * 100)}%` }}
                  />
                </div>
                <p className="mt-1 tabular-nums text-slate-400">
                  {Math.round(desk.conviction01 * 100)}% — capped lower in high-risk / chop regimes
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 text-sm md:grid-cols-2 lg:min-w-[340px]">
            <MetricTile label="Market state" value={desk.marketState} />
            <MetricTile label="Current momentum" value={desk.momentum} />
            <MetricTile label="Trade opportunity" value={desk.opportunity} accent />
            <MetricTile
              label="Live tape context"
              value={
                desk.liveContext.rsi != null
                  ? `RSI ${desk.liveContext.rsi.toFixed(1)} · Vol z ${desk.liveContext.volumeZ != null ? desk.liveContext.volumeZ.toFixed(2) : '—'}`
                  : 'RSI n/a — widen confirmation'
              }
              small
            />
          </div>
        </div>

        {quant?.marketWarning && (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-100">
            <span className="shrink-0 text-base">⏱</span>
            <p>{quant.marketWarning}</p>
          </div>
        )}
      </div>

      {/* Quant regime strip */}
      {quant && (
        <div className="glass rounded-2xl border border-blue-500/20 bg-blue-500/5 p-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/20 text-blue-400">
                <span className="text-xl">⚖</span>
              </div>
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-white">Quant regime</h3>
                <p className="text-xs font-semibold text-blue-400">{quant.state || quant.regime}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-6">
              <StatMini label="Engine signal" value={quant.signal} />
              <StatMini label="Kill switch (invalidation)" value={quant.killSwitch?.toFixed(2)} danger />
              <StatMini label="Model confidence" value={`${quant.confidence}%`} />
            </div>
          </div>
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            <div className="rounded-xl bg-white/5 p-3">
              <p className="mb-1 text-[10px] font-bold uppercase text-groww-muted">Divergence / structure</p>
              <p className="text-xs text-white">{quant.divergence || 'No divergence flagged'}</p>
            </div>
            <div className="rounded-xl bg-white/5 p-3">
              <p className="mb-1 text-[10px] font-bold uppercase text-groww-muted">Prediction graph discipline</p>
              <p className="text-xs text-groww-muted">{desk.predictionFraming.detail}</p>
            </div>
          </div>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        {/* Left: bias + scenarios + risk */}
        <div className="space-y-4 lg:col-span-1">
          <Section title="Market bias & scenarios" subtitle="Probability-weighted — not certainty">
            <div className="mb-4 flex items-center justify-between">
              <span className="text-xs text-groww-muted">Bias</span>
              <span
                className={`rounded-lg px-2 py-1 text-[10px] font-bold uppercase tracking-wider ${
                  insights?.bias === 'Bullish'
                    ? 'bg-groww-accent/20 text-groww-accent'
                    : insights?.bias === 'Bearish'
                      ? 'bg-groww-danger/20 text-groww-danger'
                      : 'bg-yellow-400/20 text-yellow-400'
                }`}
              >
                {insights?.bias || 'Neutral'}
              </span>
            </div>
            <Meter label="Bullish path" value={pb} color="bg-groww-accent" />
            <Meter label="Bearish path" value={pr} color="bg-groww-danger" />
            <Meter label="Sideways / chop" value={ps} color="bg-yellow-400" />
            <div className="mt-4 border-t border-groww-border/40 pt-4">
              <p className="mb-3 text-[10px] font-bold uppercase tracking-wide text-groww-muted">
                Probability scenarios
              </p>
              <ul className="space-y-2">
                {desk.scenarios.map((s) => (
                  <li key={s.label} className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-groww-muted">{s.label}</span>
                    <span className="font-mono font-semibold text-white">{s.pct}%</span>
                  </li>
                ))}
              </ul>
            </div>
          </Section>

          <Section title="Risk & veto gates" subtitle="Capital protection first">
            <div className="flex items-center gap-3">
              <div
                className={`flex h-12 w-12 items-center justify-center rounded-full border-4 text-[10px] font-bold ${
                  risk?.bucket === 'HIGH'
                    ? 'border-groww-danger text-groww-danger'
                    : risk?.bucket === 'MEDIUM'
                      ? 'border-yellow-400 text-yellow-400'
                      : 'border-groww-accent text-groww-accent'
                }`}
              >
                {risk?.bucket}
              </div>
              <p className="flex-1 text-xs text-groww-muted">
                ATR% ≈ {risk?.metrics?.atrPct?.toFixed(2)}% of price · Return vol proxy{' '}
                {risk?.metrics?.returnVol != null ? risk.metrics.returnVol.toFixed(4) : '—'}
              </p>
            </div>
            {risk?.warnings?.length > 0 && (
              <ul className="mt-3 space-y-2">
                {risk.warnings.map((w, i) => (
                  <li
                    key={i}
                    className="flex items-start gap-2 rounded-lg bg-groww-danger/10 p-2 text-[11px] text-groww-danger"
                  >
                    <span>⚠</span>
                    <span>{w}</span>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section title="Liquidity zones" subtitle="Ideal accumulation / distribution">
            <ZoneList title="Buy / accumulation" zones={desk.buyZones} variant="buy" />
            <ZoneList title="Sell / profit booking" zones={desk.sellZones} variant="sell" />
          </Section>

          <Section title="Holding horizon (heuristic)" subtitle="Volatility-adjusted window">
            <div className="rounded-xl border border-blue-500/20 bg-blue-500/5 p-4">
              <p className="text-lg font-bold text-blue-400">{analysis.holdingTime?.label}</p>
              <p className="mt-1 text-[11px] leading-relaxed text-groww-muted">{analysis.holdingTime?.note}</p>
            </div>
          </Section>
        </div>

        {/* Main narrative */}
        <div className="lg:col-span-2 space-y-4">
          <Section title="Current price evaluation" subtitle="Extension · proximity to liquidity · R:R realism">
            <ul className="space-y-2">
              {desk.priceEvaluation.map((line, i) => (
                <InsightRow key={i} text={line} />
              ))}
            </ul>
          </Section>

          <div className="grid gap-4 md:grid-cols-2">
            <Section title="Entry guidance" subtitle="Actionable discipline">
              <ul className="space-y-2">
                {desk.entryGuidance.map((line, i) => (
                  <InsightRow key={i} text={line} />
                ))}
              </ul>
            </Section>
            <Section title="Stop loss zone" subtitle="Dynamic invalidation">
              {desk.stopZone ? (
                <div className="space-y-2 text-sm">
                  <p className="font-mono text-lg text-white">
                    {desk.stopZone.lower?.toFixed(2)} — {desk.stopZone.upper?.toFixed(2)}
                  </p>
                  <p className="text-xs text-groww-muted">Center {desk.stopZone.center?.toFixed(2)}</p>
                  <p className="text-[11px] leading-relaxed text-groww-muted">{desk.stopZone.note}</p>
                </div>
              ) : (
                <p className="text-xs text-groww-muted">Structure insufficient — define stop from last swing + ATR manually.</p>
              )}
            </Section>
          </div>

          <Section title="Intraday targets (realistic)" subtitle="Anchored to structure — not promises">
            <div className="flex flex-wrap gap-2">
              {desk.targets.map((t) => (
                <span
                  key={t.label}
                  className="rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs text-white"
                >
                  <span className="block text-[10px] uppercase text-groww-muted">{t.label}</span>
                  <span className="font-mono text-sm">{t.price?.toFixed(2)}</span>
                </span>
              ))}
            </div>
          </Section>

          <Section title="Risk / reward quality" subtitle="Trade viability filter">
            <p className="text-sm text-white">
              {desk.riskReward.ratio != null ? (
                <>
                  Estimated R:R ≈ <span className="font-mono font-bold">{desk.riskReward.ratio.toFixed(2)}</span>
                  :1 vs modeled invalidation
                </>
              ) : (
                desk.riskReward.note
              )}
            </p>
            <p className="mt-2 text-xs text-groww-muted">{desk.riskReward.note}</p>
          </Section>

          <div className="grid gap-4 md:grid-cols-3">
            <Section title="Market psychology" subtitle="Auction narrative">
              <p className="text-sm leading-relaxed text-groww-muted">{desk.psychology}</p>
            </Section>
            <Section title="Smart money read" subtitle="Flow & sponsorship">
              <ul className="space-y-2">
                {desk.smartMoney.map((t, i) => (
                  <InsightRow key={i} text={t} />
                ))}
              </ul>
            </Section>
            <Section title="Trap detection" subtitle="Fade weak structural breaks">
              <ul className="space-y-2">
                {desk.traps.length ? (
                  desk.traps.map((t, i) => (
                    <li key={i} className="text-xs text-rose-200/95">
                      ▸ {t}
                    </li>
                  ))
                ) : (
                  <p className="text-xs text-groww-muted">No explicit trap flags — remain skeptical near extremes.</p>
                )}
              </ul>
            </Section>
          </div>

          <Section title="Position management" subtitle="After entry — survival first">
            <ul className="space-y-2">
              {desk.positionAdvice.map((t, i) => (
                <InsightRow key={i} text={t} />
              ))}
            </ul>
          </Section>

          {/* Legacy AI narrative sections */}
          <div className="glass rounded-2xl p-6">
            <div className="flex items-center gap-2 border-b border-groww-border/40 pb-4">
              <div className="h-2 w-2 animate-pulse rounded-full bg-groww-accent" />
              <h3 className="text-sm font-bold uppercase tracking-wider text-white">Context stream</h3>
            </div>

            <div className="mt-6 grid gap-6 md:grid-cols-2">
              <div>
                <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-groww-accent2">
                  Recent history behavior
                </h4>
                <ul className="space-y-2">
                  {insights?.lastWeek?.map((text, i) => (
                    <InsightItem key={i} text={text} />
                  ))}
                </ul>
              </div>
              <div>
                <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-groww-accent2">
                  Current session notes
                </h4>
                <ul className="space-y-2">
                  {insights?.currentCondition?.map((text, i) => (
                    <InsightItem key={i} text={text} />
                  ))}
                </ul>
              </div>
            </div>

            <div className="mt-6 border-t border-groww-border/40 pt-6">
              <h4 className="mb-3 text-xs font-semibold uppercase tracking-wide text-groww-accent">
                Forward-looking narrative (probability language)
              </h4>
              <div className="rounded-xl border border-groww-accent/25 bg-groww-accent/5 p-4">
                <p className="text-sm font-medium leading-relaxed text-white">
                  <span className="mr-2 opacity-60">◇</span>
                  {insights?.dayExpectation || 'No dominant scenario — liquidity rules.'}
                </p>
              </div>
            </div>

            <div className="mt-6 rounded-xl bg-white/5 p-4">
              <h4 className="mb-3 text-xs font-semibold text-white">Strategy stack</h4>
              <div className="flex flex-wrap gap-2">
                {strategy?.strategies?.slice(0, 6).map((s, i) => (
                  <div key={i} className="rounded-lg border border-groww-border/50 bg-black/30 px-3 py-2">
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-[10px] font-medium text-groww-muted">{s.name}</span>
                      <span
                        className={`text-[10px] font-bold ${s.score > 0 ? 'text-groww-accent' : 'text-groww-danger'}`}
                      >
                        {s.score > 0 ? 'Favors long' : 'Favors short'}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-1.5">
                        <div className="h-1 w-10 overflow-hidden rounded-full bg-white/5">
                          <div className="h-full bg-groww-accent2" style={{ width: `${s.confidence * 100}%` }} />
                        </div>
                        <span className="text-[9px] text-groww-muted">{Math.round(s.confidence * 100)}%</span>
                      </div>
                      <span className="text-[9px] font-semibold text-groww-accent2/80">{s.accuracy}% fit</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <p className="mt-6 border-l-2 border-groww-border/50 pl-3 text-[10px] italic text-groww-muted">
              {analysis?.disclaimer}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

function decisionTone(d) {
  if (d.includes('STRONG') && d.includes('BUY'))
    return { chip: 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200' };
  if (d.includes('STRONG') && d.includes('SELL'))
    return { chip: 'border-rose-400/50 bg-rose-500/15 text-rose-100' };
  if (d === 'BUY') return { chip: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300' };
  if (d === 'SELL') return { chip: 'border-orange-500/35 bg-orange-500/10 text-orange-200' };
  if (d === 'NO TRADE') return { chip: 'border-rose-500/40 bg-rose-950/40 text-rose-200' };
  if (d === 'REVERSAL ALERT') return { chip: 'border-violet-400/45 bg-violet-500/15 text-violet-100' };
  return { chip: 'border-slate-500/40 bg-slate-800/60 text-slate-200' };
}

function Section({ title, subtitle, children }) {
  return (
    <div className="glass rounded-2xl p-5">
      <h3 className="text-sm font-semibold text-white">{title}</h3>
      {subtitle && <p className="mb-4 text-[11px] text-groww-muted">{subtitle}</p>}
      {children}
    </div>
  );
}

function MetricTile({ label, value, accent, small }) {
  return (
    <div
      className={`rounded-xl border border-white/5 bg-black/25 px-3 py-2 ${accent ? 'border-cyan-500/25 bg-cyan-500/5' : ''}`}
    >
      <p className="text-[10px] font-bold uppercase tracking-wide text-groww-muted">{label}</p>
      <p className={`mt-1 font-semibold leading-snug text-white ${small ? 'text-[11px]' : 'text-sm'}`}>{value}</p>
    </div>
  );
}

function StatMini({ label, value, danger }) {
  return (
    <div className="text-right">
      <p className="text-[10px] uppercase tracking-widest text-groww-muted">{label}</p>
      <p className={`text-lg font-bold tabular-nums ${danger ? 'text-groww-danger' : 'text-white'}`}>{value}</p>
    </div>
  );
}

function ZoneList({ title, zones, variant }) {
  const tone =
    variant === 'buy'
      ? 'border-groww-accent/15 bg-groww-accent/5 text-groww-accent'
      : 'border-groww-danger/15 bg-groww-danger/5 text-groww-danger';
  return (
    <div className="mb-4 last:mb-0">
      <p className={`mb-2 text-[10px] font-bold uppercase ${variant === 'buy' ? 'text-groww-accent' : 'text-groww-danger'}`}>
        {title}
      </p>
      <div className="space-y-2">
        {zones?.length ? (
          zones.map((z, i) => (
            <div key={i} className={`flex items-center justify-between rounded-lg border p-2 ${tone}`}>
              <div>
                <p className="text-[10px] font-bold text-white">{z.label}</p>
                <p className="text-[9px] text-groww-muted">
                  {z.range?.[0]?.toFixed(2)} – {z.range?.[1]?.toFixed(2)}
                </p>
              </div>
              <span className="text-[9px] font-bold opacity-90">{z.strength}</span>
            </div>
          ))
        ) : (
          <p className="text-[11px] text-groww-muted">No clustered zone — use VWAP ± ATR buffer.</p>
        )}
      </div>
    </div>
  );
}

function InsightRow({ text }) {
  return (
    <li className="flex items-start gap-2 text-sm text-groww-muted">
      <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-cyan-400/80" />
      <span>{text}</span>
    </li>
  );
}

const InsightItem = memo(({ text }) => (
  <li className="flex items-start gap-2 text-sm text-groww-muted">
    <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-groww-border" />
    <span>{text}</span>
  </li>
));

function Meter({ label, value, color }) {
  return (
    <div className="mb-3">
      <div className="flex items-center justify-between text-[11px] text-groww-muted">
        <span className="font-medium">{label}</span>
        <span className="tabular-nums font-bold text-white">{value}%</span>
      </div>
      <div className="mt-1.5 h-2 w-full rounded-full bg-white/5 p-[1px]">
        <div className={`h-full rounded-full ${color} transition-all duration-1000 ease-out`} style={{ width: `${value}%` }} />
      </div>
    </div>
  );
}
