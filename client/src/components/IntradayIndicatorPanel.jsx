const colorMap = {
  'bull-strong': 'text-emerald-300',
  bull: 'text-emerald-400/90',
  'bear-strong': 'text-rose-300',
  bear: 'text-rose-400/90',
  neutral: 'text-slate-300',
};

export default function IntradayIndicatorPanel({ intraday, session }) {
  if (!intraday?.composite) return null;
  const { last, label, color } = intraday.composite;
  const cls = colorMap[color] || colorMap.neutral;
  const indian = session?.indianCashOpen;
  return (
    <div className="glass rounded-2xl p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-white">Intraday composite</h2>
        <span className="text-[11px] text-groww-muted">
          NSE/BSE cash {indian ? 'session open (IST)' : 'closed / after-hours (IST)'} · Forex 24h
        </span>
      </div>
      <div className="mt-3 flex flex-wrap items-end gap-4">
        <div>
          <p className="text-[11px] uppercase tracking-wide text-groww-muted">Score (−100…100)</p>
          <p className={`text-3xl font-bold tabular-nums ${cls}`}>{last != null ? last.toFixed(1) : '—'}</p>
        </div>
        <div>
          <p className="text-[11px] uppercase tracking-wide text-groww-muted">Bias</p>
          <p className={`text-lg font-semibold ${cls}`}>{label}</p>
        </div>
      </div>
      <p className="mt-2 text-[11px] leading-relaxed text-groww-muted">
        Combines VWAP position, 9/20 EMA structure, RSI(14) stretch, MACD histogram, Bollinger %B, and volume vs
        20-bar average. Not a buy/sell signal—risk context only.
      </p>
    </div>
  );
}
