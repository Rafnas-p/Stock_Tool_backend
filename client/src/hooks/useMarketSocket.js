import { useEffect, useRef } from 'react';

function wsUrl() {
  const env = import.meta.env.VITE_WS_URL;
  if (env) return env;
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const host = window.location.hostname;
  const port = import.meta.env.DEV ? '5173' : window.location.port;
  const p = port ? `:${port}` : '';
  return `${proto}//${host}${p}/ws`;
}

/**
 * @param {string} symbol
 * @param {boolean} enabled
 * @param {(msg: { type:string, candle?:object, quote?:object }) => void} onMessage
 */
export function useMarketSocket(symbol, enabled, onMessage) {
  const cbRef = useRef(onMessage);
  cbRef.current = onMessage;

  useEffect(() => {
    if (!enabled || !symbol) return;
    let ws;
    try {
      ws = new WebSocket(wsUrl());
    } catch {
      return;
    }
    ws.onopen = () => {
      ws.send(JSON.stringify({ type: 'subscribe', symbol }));
    };
    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data);
        if (msg?.type === 'tick' && msg.symbol?.toUpperCase() === symbol.toUpperCase()) {
          cbRef.current?.(msg);
        }
      } catch {
        /* ignore */
      }
    };
    return () => {
      try {
        ws?.send(JSON.stringify({ type: 'unsubscribe', symbol }));
      } catch {
        /* ignore */
      }
      ws?.close();
    };
  }, [symbol, enabled]);
}
