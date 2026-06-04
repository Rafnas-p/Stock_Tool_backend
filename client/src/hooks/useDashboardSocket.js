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

export function useDashboardSocket(onUpdate) {
  const cbRef = useRef(onUpdate);
  cbRef.current = onUpdate;

  useEffect(() => {
    let ws;
    let reconnectTimer;
    let mounted = true;

    function connect() {
      try {
        ws = new WebSocket(wsUrl());
      } catch {
        return;
      }
      ws.onopen = () => {
        ws.send(JSON.stringify({ type: 'subscribe_dashboard' }));
      };
      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          if (msg?.type === 'dashboard_update' && msg.intelligence) {
            cbRef.current?.(msg.intelligence);
          }
        } catch {
          /* ignore */
        }
      };
      ws.onclose = () => {
        if (mounted) {
          reconnectTimer = setTimeout(connect, 5000);
        }
      };
      ws.onerror = () => {
        ws?.close();
      };
    }

    connect();

    return () => {
      mounted = false;
      clearTimeout(reconnectTimer);
      try {
        ws?.send(JSON.stringify({ type: 'unsubscribe_dashboard' }));
      } catch { /* ignore */ }
      ws?.close();
    };
  }, []);
}
