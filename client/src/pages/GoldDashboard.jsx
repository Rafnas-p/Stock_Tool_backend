/**
 * GoldDashboard — Full-screen layout
 */
import PriceHeader from '../components/PriceHeader.jsx';
import GoldChart from '../components/GoldChart.jsx';
import NewsPanel from '../components/NewsPanel.jsx';

export default function GoldDashboard() {
  return (
    <div className="app-wrapper">
      {/* ── Top Bar ── */}
      <header className="top-bar">
        <div className="brand">
          <div className="brand-icon">🥇</div>
          <div>
            <div className="brand-name">XAUUSD PRO</div>
            <div className="brand-sub">Funded Trader</div>
          </div>
        </div>

        {/* Live Price inline */}
        <PriceHeader />

        <div className="top-bar-right">
          <span className="live-badge"><span className="live-dot" />LIVE</span>
          <span className="account-info">$1,000 · 10% Max · 3% Daily</span>
        </div>
      </header>

      {/* ── Body: Chart + Sidebar ── */}
      <div className="body-area">
        {/* Chart — fills all remaining width */}
        <GoldChart />

        {/* Sidebar */}
        <aside className="sidebar">
          <div className="sidebar-news-wrap" style={{ flex: 1, height: '100%', overflow: 'auto' }}>
            <NewsPanel />
          </div>
        </aside>
      </div>

      {/* ── Compliance / Educational Disclaimer ── */}
      <footer style={{ padding: '4px 16px', background: '#070a10', borderTop: '1px solid rgba(255,255,255,0.06)', fontSize: '10px', color: 'var(--txt-muted)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexShrink: 0 }}>
        <span>⚠️ Informational: Market structure, order blocks, and cues are for educational purposes and do not constitute financial or trading advice.</span>
        <span>XAUUSD PRO v2.0</span>
      </footer>
    </div>
  );
}
