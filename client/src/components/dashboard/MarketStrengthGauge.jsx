import { useEffect, useRef, useState } from 'react';

export function MarketStrengthGauge({ score = 50, label = 'Neutral' }) {
  const [animated, setAnimated] = useState(0);
  const rafRef = useRef(null);

  useEffect(() => {
    let start = animated;
    const end = score;
    const duration = 800;
    const t0 = performance.now();
    function step(now) {
      const elapsed = now - t0;
      const progress = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setAnimated(Math.round(start + (end - start) * eased));
      if (progress < 1) rafRef.current = requestAnimationFrame(step);
    }
    rafRef.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafRef.current);
  }, [score]);

  const color = animated >= 70 ? '#00d395' : animated >= 50 ? '#22d3ee' : animated >= 30 ? '#f59e0b' : '#ff5a5f';
  const angle = (animated / 100) * 180 - 90; // -90 to 90 degrees

  // SVG arc parameters
  const cx = 120, cy = 110, r = 85;
  const startAngle = -180;
  const endAngle = 0;
  const currentAngle = startAngle + (animated / 100) * (endAngle - startAngle);

  function arcPath(angle1, angle2) {
    const rad1 = (angle1 * Math.PI) / 180;
    const rad2 = (angle2 * Math.PI) / 180;
    const x1 = cx + r * Math.cos(rad1);
    const y1 = cy + r * Math.sin(rad1);
    const x2 = cx + r * Math.cos(rad2);
    const y2 = cy + r * Math.sin(rad2);
    const large = angle2 - angle1 > 180 ? 1 : 0;
    return `M ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2}`;
  }

  // Needle
  const needleAngle = (currentAngle * Math.PI) / 180;
  const needleLen = 65;
  const nx = cx + needleLen * Math.cos(needleAngle);
  const ny = cy + needleLen * Math.sin(needleAngle);

  return (
    <div className="glass rounded-2xl p-4 flex flex-col items-center">
      <h3 className="text-xs font-bold uppercase tracking-widest text-groww-muted mb-2">
        Market Strength
      </h3>
      <svg viewBox="0 0 240 140" className="w-full max-w-[260px]">
        {/* Background arc */}
        <path
          d={arcPath(startAngle, endAngle)}
          fill="none"
          stroke="rgba(148,163,184,0.15)"
          strokeWidth="14"
          strokeLinecap="round"
        />
        {/* Colored segments */}
        <path d={arcPath(-180, -144)} fill="none" stroke="#ff5a5f" strokeWidth="14" strokeLinecap="round" opacity="0.4" />
        <path d={arcPath(-144, -108)} fill="none" stroke="#f59e0b" strokeWidth="14" opacity="0.4" />
        <path d={arcPath(-108, -72)} fill="none" stroke="#22d3ee" strokeWidth="14" opacity="0.4" />
        <path d={arcPath(-72, -36)} fill="none" stroke="#00d395" strokeWidth="14" opacity="0.5" />
        <path d={arcPath(-36, 0)} fill="none" stroke="#00d395" strokeWidth="14" opacity="0.7" />
        {/* Active fill */}
        <path
          d={arcPath(startAngle, currentAngle)}
          fill="none"
          stroke={color}
          strokeWidth="14"
          strokeLinecap="round"
          style={{ transition: 'stroke 0.3s' }}
        />
        {/* Needle */}
        <line x1={cx} y1={cy} x2={nx} y2={ny} stroke={color} strokeWidth="2.5" strokeLinecap="round" />
        <circle cx={cx} cy={cy} r="5" fill={color} />
        {/* Score text */}
        <text x={cx} y={cy - 15} textAnchor="middle" fill={color} fontSize="32" fontWeight="bold" fontFamily="Inter, sans-serif">
          {animated}
        </text>
        <text x={cx} y={cy + 2} textAnchor="middle" fill="#94a3b8" fontSize="11" fontFamily="Inter, sans-serif">
          / 100
        </text>
      </svg>
      <span
        className="mt-1 inline-block rounded-full px-3 py-1 text-xs font-bold"
        style={{ backgroundColor: color + '22', color }}
      >
        {label}
      </span>
    </div>
  );
}
