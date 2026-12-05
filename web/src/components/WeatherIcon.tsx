import { useEffect, useState } from 'react';
import type { WeatherKind } from '../weatherCodes';

/** Icône météo animée : deux états qui alternent toutes les 2 secondes. */
export function WeatherIcon({ kind, size = 30, label }: { kind: WeatherKind; size?: number; label: string }) {
  const [alt, setAlt] = useState(false);
  useEffect(() => {
    const id = setInterval(() => setAlt((a) => !a), 2000);
    return () => clearInterval(id);
  }, []);

  const sun = (cx: number, cy: number, r: number) => (
    <g>
      <circle cx={cx} cy={cy} r={r} stroke="#D9772E" />
      <g className="wi-anim" style={{ transformOrigin: `${cx}px ${cy}px`, transform: alt ? 'rotate(20deg) scale(1.12)' : 'none', opacity: alt ? 0.55 : 1 }}>
        <path stroke="#D9772E" d={`M${cx} ${cy - r - 4}v-2.5M${cx} ${cy + r + 4}v2.5M${cx - r - 4} ${cy}h-2.5M${cx + r + 4} ${cy}h2.5M${cx - r - 2} ${cy - r - 2}l-1.6-1.6M${cx + r + 2} ${cy - r - 2}l1.6-1.6M${cx - r - 2} ${cy + r + 2}l-1.6 1.6M${cx + r + 2} ${cy + r + 2}l1.6 1.6`} />
      </g>
    </g>
  );
  const cloud = (dx = 0, fill = '#F4ECE5') => (
    <g className="wi-anim" style={{ transform: `translateX(${dx}px)` }}>
      <path d="M11 24h13a4.5 4.5 0 0 0 0-9 6 6 0 0 0-11.4 1.8A3.6 3.6 0 0 0 11 24z" fill={fill} stroke="#22303A" />
    </g>
  );
  const drops = (color: string) => (
    <g className="wi-anim" style={{ transform: alt ? 'translateY(2.5px)' : 'none', opacity: alt ? 0.45 : 1 }}>
      <path stroke={color} d="M13 26.5l-1 2.5M17.5 26.5l-1 2.5M22 26.5l-1 2.5" />
    </g>
  );

  let body;
  switch (kind) {
    case 'sun': body = sun(15, 15, 6); break;
    case 'partly': body = <>{sun(11, 10, 5)}{cloud(alt ? -2.5 : 1)}</>; break;
    case 'cloud': body = <>{cloud(alt ? -1.5 : 1.5, '#E3E7EA')}</>; break;
    case 'fog': body = (
      <g className="wi-anim" style={{ transform: alt ? 'translateX(2px)' : 'translateX(-2px)' }}>
        <path stroke="#6A7680" d="M5 11h20M3 16h22M7 21h18" />
      </g>
    ); break;
    case 'rain': body = <>{cloud(0, '#E3E7EA')}{drops('#1F5F8F')}</>; break;
    case 'snow': body = (
      <>{cloud(0, '#E3E7EA')}
        <g className="wi-anim" style={{ transform: alt ? 'translateY(2px) rotate(8deg)' : 'none', opacity: alt ? 0.6 : 1, transformOrigin: '17px 28px' }}>
          <path stroke="#6A9CC2" d="M13 27.5v2M12 28.5h2M18 27.5v2M17 28.5h2M23 27.5v2M22 28.5h2" />
        </g>
      </>
    ); break;
    case 'storm': body = (
      <>{cloud(0, '#C9CFD4')}
        <path className="wi-anim" style={{ opacity: alt ? 1 : 0.25 }} d="M18 24l-3 4h3l-2 4" stroke="#D9A21E" />
      </>
    ); break;
  }

  return (
    <svg role="img" aria-label={label} width={size} height={size} viewBox="0 0 32 32" fill="none" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" style={{ overflow: 'visible' }}>
      {body}
    </svg>
  );
}
