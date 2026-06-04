import { useEffect, useState } from 'react';

export function AiInsightPanel({ insights = [] }) {
  const [visibleCount, setVisibleCount] = useState(0);

  useEffect(() => {
    setVisibleCount(0);
    const timer = setInterval(() => {
      setVisibleCount(c => {
        if (c >= insights.length) {
          clearInterval(timer);
          return c;
        }
        return c + 1;
      });
    }, 200);
    return () => clearInterval(timer);
  }, [insights]);

  if (!insights.length) return null;

  function biasColor(bias) {
    if (bias === 'bullish') return 'border-l-emerald-500 text-emerald-300';
    if (bias === 'bearish') return 'border-l-rose-500 text-rose-300';
    return 'border-l-cyan-500 text-cyan-300';
  }

  function biasIcon(bias) {
    if (bias === 'bullish') return '\u{25B2}';
    if (bias === 'bearish') return '\u{25BC}';
    return '\u{25CF}';
  }

  return (
    <div className="glass rounded-2xl p-4">
      <div className="flex items-center gap-2 mb-3">
        <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-cyan-500 to-purple-500 flex items-center justify-center">
          <span className="text-[10px] font-bold text-white">AI</span>
        </div>
        <h3 className="text-xs font-bold uppercase tracking-widest text-groww-muted">
          AI Market Insights
        </h3>
      </div>

      <div className="space-y-2">
        {insights.slice(0, visibleCount).map((insight, i) => (
          <div
            key={i}
            className={`rounded-lg border-l-2 bg-white/5 px-3 py-2 transition-all duration-300 ${biasColor(insight.bias)}`}
            style={{ animationDelay: `${i * 100}ms` }}
          >
            <div className="flex items-start gap-2">
              <span className="text-xs mt-0.5">{biasIcon(insight.bias)}</span>
              <p className="text-xs text-white/90 leading-relaxed">{insight.text}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
