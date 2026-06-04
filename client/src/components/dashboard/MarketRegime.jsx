export function MarketRegime({ regime }) {
  if (!regime) return null;

  const regimeIcons = {
    'Trend Day': { icon: '\u{1F4C8}', color: 'text-emerald-400', bg: 'bg-emerald-500/10', border: 'border-emerald-500/20' },
    'Range Day': { icon: '\u{1F4CF}', color: 'text-yellow-400', bg: 'bg-yellow-500/10', border: 'border-yellow-500/20' },
    'Reversal Day': { icon: '\u{1F504}', color: 'text-cyan-400', bg: 'bg-cyan-500/10', border: 'border-cyan-500/20' },
    'Gap Fill Day': { icon: '\u{1F573}\u{FE0F}', color: 'text-purple-400', bg: 'bg-purple-500/10', border: 'border-purple-500/20' },
    'Gap and Go': { icon: '\u{1F680}', color: 'text-emerald-400', bg: 'bg-emerald-500/10', border: 'border-emerald-500/20' },
    'Expiry Volatility': { icon: '\u{26A1}', color: 'text-orange-400', bg: 'bg-orange-500/10', border: 'border-orange-500/20' },
    'News Driven Day': { icon: '\u{1F4F0}', color: 'text-blue-400', bg: 'bg-blue-500/10', border: 'border-blue-500/20' },
  };

  const config = regimeIcons[regime.regime] || { icon: '\u{2753}', color: 'text-groww-muted', bg: 'bg-white/5', border: 'border-white/5' };
  const confidenceColor = regime.confidence >= 75 ? 'text-emerald-400' : regime.confidence >= 50 ? 'text-yellow-400' : 'text-groww-muted';

  return (
    <div className={`glass rounded-2xl p-4 border ${config.border}`}>
      <h3 className="text-xs font-bold uppercase tracking-widest text-groww-muted mb-3">
        Market Regime
      </h3>

      <div className="flex items-center gap-3">
        <div className={`w-12 h-12 rounded-xl ${config.bg} flex items-center justify-center text-xl`}>
          {config.icon}
        </div>
        <div>
          <p className={`text-lg font-bold ${config.color}`}>{regime.regime}</p>
          <p className="text-xs text-groww-muted">
            Confidence: <span className={`font-bold ${confidenceColor}`}>{regime.confidence}%</span>
          </p>
          {regime.direction && (
            <p className={`text-[10px] font-bold ${regime.direction === 'Bullish' ? 'text-emerald-400' : 'text-rose-400'}`}>
              {regime.direction} Bias
            </p>
          )}
        </div>
      </div>

      {/* Confidence bar */}
      <div className="mt-3 h-1.5 w-full rounded-full bg-white/5 overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-700 ${regime.confidence >= 75 ? 'bg-emerald-500' : regime.confidence >= 50 ? 'bg-yellow-500' : 'bg-white/20'}`}
          style={{ width: `${regime.confidence}%` }}
        />
      </div>
    </div>
  );
}
