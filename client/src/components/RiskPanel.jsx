/**
 * RiskPanel — Compact version for sidebar
 */
import { useState, useEffect } from 'react';

const INIT_BAL   = 1000;
const MAX_LOSS   = INIT_BAL * 0.10; // $100
const DAILY_LOSS = INIT_BAL * 0.03; // $30

function clamp(v, mn, mx) { return Math.min(Math.max(v, mn), mx); }
function load() {
  try { const s = localStorage.getItem('xauusd_risk'); if (s) return JSON.parse(s); } catch (_) {}
  return { dailyPnl: 0, totalPnl: 0, trades: 0, lastDate: new Date().toDateString() };
}
function save(s) { localStorage.setItem('xauusd_risk', JSON.stringify(s)); }

export default function RiskPanel() {
  const [st, setSt]   = useState(load);
  const [inp, setInp] = useState('');

  useEffect(() => {
    const today = new Date().toDateString();
    if (st.lastDate !== today) {
      const n = { ...st, dailyPnl: 0, trades: 0, lastDate: today };
      setSt(n); save(n);
    }
  }, []);

  function add() {
    const v = parseFloat(inp);
    if (isNaN(v)) return;
    const n = { ...st, dailyPnl: +(st.dailyPnl + v).toFixed(2), totalPnl: +(st.totalPnl + v).toFixed(2), trades: st.trades + 1, lastDate: new Date().toDateString() };
    setSt(n); save(n); setInp('');
  }
  function resetDay() { const n = { ...st, dailyPnl: 0, trades: 0, lastDate: new Date().toDateString() }; setSt(n); save(n); }
  function resetAll() { const n = { dailyPnl: 0, totalPnl: 0, trades: 0, lastDate: new Date().toDateString() }; setSt(n); save(n); }

  const bal       = INIT_BAL + st.totalPnl;
  const dayLoss   = Math.max(0, -st.dailyPnl);
  const totLoss   = Math.max(0, -st.totalPnl);
  const dayPct    = clamp((dayLoss / DAILY_LOSS) * 100, 0, 100);
  const maxPct    = clamp((totLoss / MAX_LOSS)   * 100, 0, 100);
  const dayRemain = Math.max(0, DAILY_LOSS - dayLoss);
  const maxRemain = Math.max(0, MAX_LOSS   - totLoss);

  const status = dayPct >= 100 || maxPct >= 100 ? 'danger' : dayPct >= 70 || maxPct >= 70 ? 'warning' : 'safe';
  const dayFill = dayPct >= 100 ? 'danger' : dayPct >= 70 ? 'warn' : 'daily';
  const maxFill = maxPct >= 100 ? 'danger' : maxPct >= 70 ? 'warn' : 'max';

  return (
    <div className="risk">
      <div className="risk-head">
        <h3>⚖️ Risk Management</h3>
        <span className={`risk-badge ${status}`}>
          {status === 'safe' ? '● SAFE' : status === 'warning' ? '⚠ WARNING' : '🚨 STOP'}
        </span>
      </div>

      <div className="balance-row">
        <div className="balance-lbl">Account Balance</div>
        <div className="balance-val" style={{ color: bal >= INIT_BAL ? 'var(--gold)' : 'var(--red)' }}>
          ${bal.toFixed(2)}
        </div>
        <div className="balance-sub">
          {st.totalPnl >= 0 ? '+' : ''}{st.totalPnl.toFixed(2)} total P&L
        </div>
      </div>

      {status === 'danger' && dayPct >= 100 && <div className="alert-banner danger">🚨 Daily limit hit! No more trades today.</div>}
      {status === 'danger' && maxPct >= 100 && <div className="alert-banner danger">🚨 Max loss reached! Account blocked.</div>}
      {status === 'warning' && <div className="alert-banner warn">⚠️ Approaching limit — reduce size!</div>}

      <div className="rbar-group">
        <div className="rbar-head">
          <span className="rbar-lbl">📅 Daily (3% / $30)</span>
          <span className="rbar-vals" style={{ color: dayPct >= 70 ? 'var(--red)' : 'var(--txt)' }}>${dayLoss.toFixed(2)} / $30</span>
        </div>
        <div className="rbar-track">
          <div className={`rbar-fill ${dayFill}`} style={{ width: `${dayPct}%` }} />
        </div>
        <div className="rbar-remain">Remaining: <strong style={{ color: 'var(--txt-sec)' }}>${dayRemain.toFixed(2)}</strong></div>
      </div>

      <div className="rbar-group">
        <div className="rbar-head">
          <span className="rbar-lbl">🔒 Max Loss (10% / $100)</span>
          <span className="rbar-vals" style={{ color: maxPct >= 70 ? 'var(--red)' : 'var(--txt)' }}>${totLoss.toFixed(2)} / $100</span>
        </div>
        <div className="rbar-track">
          <div className={`rbar-fill ${maxFill}`} style={{ width: `${maxPct}%` }} />
        </div>
        <div className="rbar-remain">Remaining: <strong style={{ color: 'var(--txt-sec)' }}>${maxRemain.toFixed(2)}</strong></div>
      </div>

      <div style={{ fontSize: 9, color: 'var(--txt-muted)', marginBottom: 8 }}>Add trade result:</div>
      <div className="pnl-row">
        <input className="pnl-input" type="number" step="0.01" placeholder="e.g. -12.50 or +25" value={inp}
          onChange={e => setInp(e.target.value)} onKeyDown={e => e.key === 'Enter' && add()} />
        <button className="pnl-add" onClick={add}>Add</button>
      </div>

      <div className="stats-grid">
        <div className="stat-box">
          <div className="stat-lbl">Today P&L</div>
          <div className="stat-val" style={{ color: st.dailyPnl >= 0 ? 'var(--green)' : 'var(--red)' }}>
            {st.dailyPnl >= 0 ? '+' : ''}{st.dailyPnl.toFixed(2)}
          </div>
        </div>
        <div className="stat-box">
          <div className="stat-lbl">Trades Today</div>
          <div className="stat-val" style={{ color: 'var(--gold)' }}>{st.trades}</div>
        </div>
        <div className="stat-box">
          <div className="stat-lbl">Max/Trade</div>
          <div className="stat-val" style={{ color: 'var(--blue)' }}>$10</div>
        </div>
        <div className="stat-box">
          <div className="stat-lbl">R:R Target</div>
          <div className="stat-val" style={{ color: 'var(--purple)' }}>1:2</div>
        </div>
      </div>

      <div className="reset-row">
        <button className="reset-btn" onClick={resetDay}>↺ Reset Day</button>
        <button className="reset-btn" onClick={resetAll}>↺ Reset All</button>
      </div>
    </div>
  );
}
