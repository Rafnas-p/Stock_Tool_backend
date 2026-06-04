import { useEffect, useRef, useState } from 'react';

export function NotificationBell({ alerts = [] }) {
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [soundOn, setSoundOn] = useState(false);
  const prevCountRef = useRef(alerts.length);
  const audioRef = useRef(null);

  useEffect(() => {
    if (alerts.length > prevCountRef.current) {
      setUnread(u => u + (alerts.length - prevCountRef.current));
      if (soundOn && audioRef.current) {
        audioRef.current.currentTime = 0;
        audioRef.current.play().catch(() => {});
      }
      // Desktop notification
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        const latest = alerts[0];
        if (latest) {
          new Notification('Market Alert', { body: latest.text || latest.type, icon: '/favicon.ico' });
        }
      }
    }
    prevCountRef.current = alerts.length;
  }, [alerts, soundOn]);

  function requestPermission() {
    if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
      Notification.requestPermission();
    }
  }

  function toggleOpen() {
    setOpen(o => !o);
    if (!open) setUnread(0);
  }

  function typeColor(type) {
    if (!type) return 'text-groww-muted';
    const t = type.toLowerCase();
    if (t.includes('bullish') || t.includes('buying') || t.includes('long')) return 'text-emerald-400';
    if (t.includes('bearish') || t.includes('selling') || t.includes('short')) return 'text-rose-400';
    if (t.includes('rotation')) return 'text-cyan-400';
    return 'text-yellow-400';
  }

  return (
    <div className="relative">
      <button
        onClick={() => { toggleOpen(); requestPermission(); }}
        className="relative rounded-xl border border-groww-border bg-white/5 px-3 py-2 text-sm text-white transition hover:bg-white/10"
      >
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
        </svg>
        {unread > 0 && (
          <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-groww-danger text-[9px] font-bold text-white">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {/* Sound toggle */}
      <button
        onClick={() => setSoundOn(s => !s)}
        className={`absolute -bottom-1 -right-1 w-4 h-4 rounded-full flex items-center justify-center text-[8px] ${soundOn ? 'bg-groww-accent text-white' : 'bg-white/10 text-groww-muted'}`}
        title={soundOn ? 'Sound on' : 'Sound off'}
      >
        {soundOn ? '\u{1F50A}' : '\u{1F507}'}
      </button>

      {/* Audio element */}
      <audio ref={audioRef} preload="none">
        <source src="data:audio/wav;base64,UklGRl9vT19teleXRpcg==" type="audio/wav" />
      </audio>

      {/* Dropdown */}
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-full mt-2 z-50 w-80 max-h-96 overflow-auto scroll-thin rounded-2xl border border-groww-border bg-groww-bg shadow-glass">
            <div className="sticky top-0 border-b border-groww-border bg-groww-bg/90 backdrop-blur px-4 py-2">
              <h4 className="text-xs font-bold uppercase tracking-widest text-groww-muted">
                Notifications ({alerts.length})
              </h4>
            </div>
            <div className="divide-y divide-groww-border/30">
              {alerts.length === 0 && (
                <p className="text-xs text-groww-muted text-center py-6">No alerts yet</p>
              )}
              {alerts.slice(0, 20).map((a, i) => (
                <div key={i} className="px-4 py-2.5 hover:bg-white/5 transition">
                  <div className="flex items-center gap-2">
                    <span className={`text-[10px] font-bold uppercase ${typeColor(a.type)}`}>
                      {a.type || 'Alert'}
                    </span>
                    <span className="text-[9px] text-groww-muted ml-auto">{a.time || ''}</span>
                  </div>
                  <p className="text-xs text-white mt-0.5">{a.text}</p>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
