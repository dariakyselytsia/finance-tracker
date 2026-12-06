import { useEffect, useState } from 'react';
import styles from './Loader.module.css';

const VARIANTS = ['butterfly', 'bloom', 'garden'] as const;
type Variant = (typeof VARIANTS)[number];

/** Picked once per page load, so the splash doesn't change mid-way through loading. */
const pageVariant: Variant = VARIANTS[Math.floor(Math.random() * VARIANTS.length)];

/**
 * True once the page has been open for `ms`, so the splash shows long enough
 * to be seen rather than flashing for a few milliseconds.
 */
export function useSplashDone(ms = 900): boolean {
  const [done, setDone] = useState(() => performance.now() >= ms);
  useEffect(() => {
    if (done) return;
    const t = setTimeout(() => setDone(true), ms - performance.now());
    return () => clearTimeout(t);
  }, [done, ms]);
  return done;
}

/** The loading screen: a butterfly, a blooming flower or a little garden, at random. */
export function Loader({ variant = pageVariant }: { variant?: Variant }) {
  return (
    <div className={styles.splash} role="status" aria-live="polite">
      <div className={styles.art} aria-hidden="true">
        {variant === 'butterfly' ? <Butterfly /> : variant === 'bloom' ? <Bloom /> : <Garden />}
      </div>
      <p className={styles.text}>
        завантаження<span className={styles.dots}>…</span>
      </p>
    </div>
  );
}

function Butterfly() {
  return (
    <svg viewBox="0 0 160 160" className={styles.svg}>
      <defs>
        <linearGradient id="ld-wing-l" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f0b8c8" />
          <stop offset="1" stopColor="#c46a85" />
        </linearGradient>
        <linearGradient id="ld-wing-r" x1="1" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#b9a6d6" />
          <stop offset="1" stopColor="#4f7fb8" />
        </linearGradient>
      </defs>
      <g className={styles.flutter}>
        <g className={styles.wingLeft}>
          <path d="M78 74 C 50 30, 14 34, 22 66 C 28 86, 58 88, 78 80 Z" fill="url(#ld-wing-l)" />
          <path d="M78 84 C 54 92, 34 112, 48 124 C 62 134, 76 108, 78 90 Z" fill="url(#ld-wing-l)" opacity="0.85" />
          <circle cx="44" cy="62" r="6" fill="#ffffff" opacity="0.55" />
        </g>
        <g className={styles.wingRight}>
          <path d="M82 74 C 110 30, 146 34, 138 66 C 132 86, 102 88, 82 80 Z" fill="url(#ld-wing-r)" />
          <path d="M82 84 C 106 92, 126 112, 112 124 C 98 134, 84 108, 82 90 Z" fill="url(#ld-wing-r)" opacity="0.85" />
          <circle cx="116" cy="62" r="6" fill="#ffffff" opacity="0.55" />
        </g>
        <ellipse cx="80" cy="84" rx="4" ry="22" fill="#3d2a3a" />
        <path
          d="M79 64 C 74 52, 70 48, 66 46 M81 64 C 86 52, 90 48, 94 46"
          stroke="#3d2a3a"
          strokeWidth="2"
          fill="none"
          strokeLinecap="round"
        />
      </g>
      <g className={styles.sparkles}>
        <circle cx="26" cy="30" r="3" fill="#f0b8c8" />
        <circle cx="138" cy="118" r="3" fill="#a9c4ea" />
        <circle cx="132" cy="26" r="2.5" fill="#b9a6d6" />
      </g>
    </svg>
  );
}

const PETALS = ['#f0b8c8', '#b9a6d6', '#a9c4ea', '#c46a85', '#8f7bb3', '#7ea3d6', '#f0b8c8', '#b9a6d6'];

function Bloom() {
  return (
    <svg viewBox="0 0 160 160" className={styles.svg}>
      <g className={styles.spin}>
        {PETALS.map((color, i) => (
          <g key={i} transform={`rotate(${i * 45} 80 80)`}>
            <ellipse
              className={styles.petal}
              style={{ animationDelay: `${i * 0.12}s` }}
              cx="80"
              cy="46"
              rx="15"
              ry="28"
              fill={color}
              opacity="0.9"
            />
          </g>
        ))}
      </g>
      <circle cx="80" cy="80" r="15" fill="#fff4e6" />
      <circle cx="80" cy="80" r="15" fill="none" stroke="#f0b8c8" strokeWidth="3" strokeDasharray="2 5" />
    </svg>
  );
}

function Flower({ x, color, light, delay }: { x: number; color: string; light: string; delay: number }) {
  return (
    <g className={styles.sway} style={{ animationDelay: `${delay}s`, transformOrigin: `${x}px 150px` }}>
      <path d={`M${x} 150 C ${x - 6} 128, ${x + 6} 112, ${x} 92`} stroke="#8fae8a" strokeWidth="3" fill="none" />
      <ellipse cx={x + 9} cy="124" rx="8" ry="4" fill="#a9c79f" transform={`rotate(-30 ${x + 9} 124)`} />
      <g className={styles.pop} style={{ animationDelay: `${delay}s`, transformOrigin: `${x}px 80px` }}>
        {[0, 72, 144, 216, 288].map((a) => (
          <ellipse
            key={a}
            cx={x}
            cy="68"
            rx="8"
            ry="13"
            fill={a % 144 === 0 ? color : light}
            transform={`rotate(${a} ${x} 80)`}
          />
        ))}
        <circle cx={x} cy="80" r="6" fill="#fff4e6" />
      </g>
    </g>
  );
}

function Garden() {
  return (
    <svg viewBox="0 0 160 160" className={styles.svg}>
      <Flower x={36} color="#c46a85" light="#f0b8c8" delay={0} />
      <Flower x={80} color="#6b5a8a" light="#b9a6d6" delay={0.3} />
      <Flower x={124} color="#4f7fb8" light="#a9c4ea" delay={0.6} />
      <path d="M8 150 H152" stroke="#e6dcec" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}
