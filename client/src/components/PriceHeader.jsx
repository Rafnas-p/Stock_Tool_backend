/**
 * PriceHeader — Compact inline bar for top nav
 */
import { useEffect, useState, useRef } from 'react';

export default function PriceHeader() {
  const [q, setQ] = useState(null);
  const prev = useRef(null);
  const [flash, setFlash] = useState('');
  const flashTimer = useRef(null);
  const isMounted = useRef(true);

  async function fetchPrice() {
    if (document.hidden) return;
    try {
      const res = await fetch('/api/gold/price');
      if (!res.ok || !isMounted.current) return;
      const data = await res.json();
      if (!isMounted.current) return;

      if (prev.current && data.price !== prev.current) {
        if (flashTimer.current) clearTimeout(flashTimer.current);
        setFlash(data.price > prev.current ? 'up' : 'dn');
        flashTimer.current = setTimeout(() => {
          if (isMounted.current) setFlash('');
        }, 500);
      }
      prev.current = data.price;
      setQ(data);
    } catch (_) {}
  }

  useEffect(() => {
    isMounted.current = true;
    fetchPrice();

    const id = setInterval(fetchPrice, 15000);

    const onVisible = () => {
      if (!document.hidden) fetchPrice();
    };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      isMounted.current = false;
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
      if (flashTimer.current) clearTimeout(flashTimer.current);
    };
  }, []);

  if (!q) return (
    <div className="inline-price">
      <div className="skel" style={{ width: 60, height: 14 }} />
      <div className="skel" style={{ width: 120, height: 22 }} />
      <div className="skel" style={{ width: 80, height: 14 }} />
    </div>
  );

  const isUp = q.changePct >= 0;
  const color = isUp ? 'var(--green)' : 'var(--red)';
  const flashShadow = flash === 'up'
    ? { textShadow: '0 0 18px rgba(34,197,94,0.8)' }
    : flash === 'dn'
    ? { textShadow: '0 0 18px rgba(239,68,68,0.8)' }
    : {};

  return (
    <div className="inline-price">
      <div>
        <div className="inline-symbol">XAU/USD · {q.source}</div>
      </div>
      <div className="inline-price-val" style={{ color: isUp ? 'var(--txt)' : 'var(--txt)', transition: 'text-shadow 0.3s', ...flashShadow }}>
        {q.price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
      </div>
      <div className="inline-change" style={{ color }}>
        {isUp ? '▲ +' : '▼ '}{q.change.toFixed(2)} ({isUp ? '+' : ''}{q.changePct.toFixed(2)}%)
      </div>
      <div className="inline-ohlc">
        {[['O', q.open], ['H', q.high], ['L', q.low], ['P', q.prevClose]].map(([l, v]) => (
          <div key={l} className="inline-ohlc-item">
            <span className="inline-ohlc-lbl">{l}</span>
            <span className="inline-ohlc-val">{v?.toFixed(2) ?? '—'}</span>
          </div>
        ))}
      </div>
      <div className="inline-bidask">
        <span className="inline-bid">B: {q.bid.toFixed(2)}</span>
        <span className="inline-spread">|</span>
        <span className="inline-ask">A: {q.ask.toFixed(2)}</span>
        <span className="inline-spread">Spread: {q.spread}</span>
      </div>
    </div>
  );
}
