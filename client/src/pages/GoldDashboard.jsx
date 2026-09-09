/**
 * GoldDashboard — Full-screen layout
 */
import PriceHeader from '../components/PriceHeader.jsx';
import GoldChart from '../components/GoldChart.jsx';
import RiskPanel from '../components/RiskPanel.jsx';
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
          <div className="sidebar-risk-wrap">
            <RiskPanel />
          </div>
          <div className="sidebar-news-wrap">
            <NewsPanel />
          </div>
        </aside>
      </div>
    </div>
  );
}
