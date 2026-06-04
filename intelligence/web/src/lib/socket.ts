import { io, Socket } from 'socket.io-client';
import type { IntelligenceSnapshot } from '../types/intelligence';

function apiBase(): string {
  const v = import.meta.env.VITE_INTEL_API_URL as string | undefined;
  if (v) return v.replace(/\/$/, '');
  return '';
}

export function connectIntelSocket(
  symbol: string,
  onSnap: (s: IntelligenceSnapshot) => void,
  onStatus: (connected: boolean, err?: string) => void
): Socket {
  const base = apiBase();
  const socket = io(base || undefined, {
    path: '/socket.io',
    transports: ['websocket', 'polling'],
    autoConnect: true,
  });

  socket.on('connect', () => {
    onStatus(true);
    socket.emit('intel:subscribe', { symbol });
  });

  socket.on('disconnect', () => onStatus(false));

  socket.on('connect_error', (e) => {
    onStatus(false, e.message);
  });

  socket.on('intel:snapshot', (snap: IntelligenceSnapshot) => {
    if (snap?.symbol?.toUpperCase() === symbol.toUpperCase()) onSnap(snap);
  });

  return socket;
}
