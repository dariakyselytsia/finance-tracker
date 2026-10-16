import { createContext, useContext, useEffect, useState } from 'react';
import { sphere } from './asciiSphere';
import { noirCherries } from './NoirDecor';
import styles from './ThemeChrome.module.css';
import type { ThemeId } from './themes';

/** The theme in use, for the bits of decoration that are markup rather than CSS. */
export const ThemeContext = createContext<ThemeId>('classic');

/** The line above the page title. */
export function Kicker({ className }: { className: string }) {
  const theme = useContext(ThemeContext);
  return (
    <div className={className}>
      {theme === 'matrix'
        ? String.raw`C:\Users\duo> наші_фінанси.exe`
        : theme === 'classic'
          ? 'our cozy space / money tracker :˚✧₊'
          : theme === 'noir'
            ? 'vol. 1 — щоденник на двох — ♡ ✧'
            : 'her ✧ his ✧ ours'}
    </div>
  );
}

/** Under the page title: Retro's LED and version, Matrix's status line. */
export function HeaderExtra() {
  const theme = useContext(ThemeContext);
  if (theme === 'retro')
    return (
      <div className={styles.brand} aria-hidden="true">
        <span className={styles.led} />
        <span>money tracker ✧ v1.0</span>
      </div>
    );
  if (theme === 'matrix')
    return (
      <div className={styles.sub} aria-hidden="true">
        <span>finance.exe // v1.0</span>
        <span className={styles.subMid}>&lt;--[ :: ]--&gt;</span>
        <span>{new Date().getFullYear()}</span>
      </div>
    );
  return null;
}

/** The last line of the page. */
export function ThemeFooter() {
  const theme = useContext(ThemeContext);
  if (theme === 'matrix') return <p className={styles.footer}>-=[ 0x7EA ]=- // end of file</p>;
  if (theme === 'noir') return <p className={styles.script}>з любов'ю, ♡ ✧</p>;
  return <p className={styles.footer}>₊˚⊹ легких фінансів ⊹˚₊</p>;
}

const SPARKLES = ['♡', '✧', '★', '˚', '✦', '₊', '♡', '✧', '✦', '˚', '★', '₊'];

/** Retro's background: sparkles twinkling here and there, fixed to the screen. */
export function RetroDecor() {
  return (
    <div aria-hidden="true" className={styles.sparkles}>
      {SPARKLES.map((s, i) => (
        <span
          key={i}
          className={styles.sparkle}
          style={{
            left: `${(i * 37 + 7) % 96}%`,
            top: `${(i * 53 + 11) % 92}%`,
            animationDelay: `${(i * 0.7) % 4}s`,
            fontSize: `${12 + ((i * 5) % 12)}px`,
          }}
        >
          {s}
        </span>
      ))}
    </div>
  );
}

/**
 * Decoration inside a "screen" card (the month's totals), from pack-list:
 * Classic's bow on the card's edge, Retro's ticker running along the LCD, Noir's cherries,
 * Matrix's rotating ASCII globe (which stops for reduced motion and in a hidden tab).
 */
export function ScreenArt({ ticker }: { ticker: string }) {
  const theme = useContext(ThemeContext);
  if (theme === 'matrix') return <Globe />;
  if (theme === 'noir')
    return <img src={noirCherries} alt="" className={styles.cherries} data-decor="art" aria-hidden="true" />;
  if (theme === 'retro')
    return (
      <div className={styles.ticker} aria-hidden="true">
        <span className={styles.tickerText}>
          {ticker} ✦ {ticker} ✦{' '}
        </span>
      </div>
    );
  return <Bow className={styles.screenBow} />;
}

/** Pack-list's bow. */
export function Bow({ className }: { className?: string }) {
  return (
    <svg className={className} width="66" height="39" viewBox="0 0 132 78" fill="none" aria-hidden="true">
      <path className={styles.petal} d="M66 34 C 50 8, 14 6, 10 24 C 6 42, 40 44, 66 34 Z" />
      <path className={styles.petal} d="M66 34 C 82 8, 118 6, 122 24 C 126 42, 92 44, 66 34 Z" />
      <path className={styles.tail} d="M60 36 C 52 50, 44 62, 30 74" />
      <path className={styles.tail} d="M72 36 C 80 50, 90 62, 104 72" />
      <ellipse className={styles.knot} cx="66" cy="34" rx="8" ry="7" />
    </svg>
  );
}

function Globe() {
  const [angle, setAngle] = useState(0);
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const id = setInterval(() => {
      if (!document.hidden) setAngle((a) => a + 0.12);
    }, 140);
    return () => clearInterval(id);
  }, []);
  return (
    <pre aria-hidden="true" className={styles.globe} data-decor="art">
      {sphere(angle)}
    </pre>
  );
}
