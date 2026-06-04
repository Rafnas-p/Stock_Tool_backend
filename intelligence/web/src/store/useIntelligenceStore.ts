import { create } from 'zustand';
import type { IntelligenceSnapshot } from '../types/intelligence';

interface IntelState {
  symbol: string;
  snapshot: IntelligenceSnapshot | null;
  connected: boolean;
  lastError: string | null;
  setSymbol: (s: string) => void;
  setSnapshot: (s: IntelligenceSnapshot | null) => void;
  setConnected: (c: boolean) => void;
  setError: (e: string | null) => void;
}

export const useIntelligenceStore = create<IntelState>((set) => ({
  symbol: 'RELIANCE.NS',
  snapshot: null,
  connected: false,
  lastError: null,
  setSymbol: (symbol) => set({ symbol: symbol.toUpperCase() }),
  setSnapshot: (snapshot) => set({ snapshot }),
  setConnected: (connected) => set({ connected }),
  setError: (lastError) => set({ lastError }),
}));
