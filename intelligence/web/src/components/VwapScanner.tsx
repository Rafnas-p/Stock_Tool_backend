import React from 'react';
import { useIntelligenceStore } from '../store/useIntelligenceStore';

export const VwapScanner: React.FC = () => {
  const { symbol, snapshot } = useIntelligenceStore();
  const vwapStrategy = snapshot?.vwapStrategy;

  // Only render if it's the target symbol or we have state (allow showing even if no state yet for XAUUSD)
  if (symbol !== 'XAUUSD' && !symbol.includes('XAU')) {
    return null;
  }

  const state = vwapStrategy?.state || 'NO_SETUP';
  const setupType = vwapStrategy?.setupType;
  const triggerPrice = vwapStrategy?.triggerPrice;
  const targetPrice = vwapStrategy?.targetPrice;
  const stopLossPrice = vwapStrategy?.stopLossPrice;

  // Design aesthetics: premium, glassmorphism, dynamic colors based on state
  const stateColors: Record<string, string> = {
    NO_SETUP: 'bg-gray-800/40 text-gray-400 border-gray-700',
    SETUP_FORMING: 'bg-yellow-900/40 text-yellow-400 border-yellow-700/50 animate-pulse',
    ORDER_PENDING: 'bg-blue-900/40 text-blue-400 border-blue-700/50',
    ACTIVE_TRADE: 'bg-emerald-900/40 text-emerald-400 border-emerald-700/50',
    INVALIDATED: 'bg-red-900/40 text-red-400 border-red-700/50',
  };

  const colorClass = stateColors[state] || stateColors.NO_SETUP;

  return (
    <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-black/40 backdrop-blur-md p-6 shadow-2xl transition-all duration-300 hover:border-white/20">
      <div className="absolute top-0 right-0 p-4 opacity-10 pointer-events-none">
        <svg width="120" height="120" viewBox="0 0 24 24" fill="currentColor">
          <path d="M12 2L2 22h20L12 2zm0 4.5l6.5 13.5h-13L12 6.5z" />
        </svg>
      </div>

      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-2xl font-black tracking-tighter text-white">XAUUSD VWAP</h2>
          <p className="text-xs font-medium uppercase tracking-widest text-gray-500">5-Min Strategy Scanner</p>
        </div>
        <div className={`px-4 py-1.5 rounded-full text-xs font-bold border backdrop-blur-md shadow-lg ${colorClass}`}>
          {state.replace('_', ' ')}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 mt-6">
        <div className="p-4 rounded-xl bg-white/5 border border-white/5 transition-colors hover:bg-white/10">
          <div className="text-[10px] uppercase tracking-wider text-gray-500 mb-1">Setup Type</div>
          <div className={`text-xl font-bold ${setupType === 'LONG' ? 'text-green-400' : setupType === 'SHORT' ? 'text-red-400' : 'text-gray-400'}`}>
            {setupType || 'WAITING'}
          </div>
        </div>

        <div className="p-4 rounded-xl bg-white/5 border border-white/5 transition-colors hover:bg-white/10">
          <div className="text-[10px] uppercase tracking-wider text-gray-500 mb-1">Trigger Price</div>
          <div className="text-xl font-bold text-white font-mono">
            {triggerPrice ? triggerPrice.toFixed(2) : '---'}
          </div>
        </div>

        <div className="p-4 rounded-xl bg-white/5 border border-white/5 transition-colors hover:bg-white/10">
          <div className="text-[10px] uppercase tracking-wider text-emerald-500 mb-1">Target Price (1:3)</div>
          <div className="text-xl font-bold text-emerald-400 font-mono">
            {targetPrice ? targetPrice.toFixed(2) : '---'}
          </div>
        </div>

        <div className="p-4 rounded-xl bg-white/5 border border-white/5 transition-colors hover:bg-white/10">
          <div className="text-[10px] uppercase tracking-wider text-red-500 mb-1">Stop Loss</div>
          <div className="text-xl font-bold text-red-400 font-mono">
            {stopLossPrice ? stopLossPrice.toFixed(2) : '---'}
          </div>
        </div>
      </div>
    </div>
  );
};
