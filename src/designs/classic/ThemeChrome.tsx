import { createContext, useContext, useEffect, useState } from 'react';
import { sphere } from './asciiSphere';
import styles from './ThemeChrome.module.css';
import type { ThemeId } from './themes';

/** The theme in use, for the bits of decoration that are markup rather than CSS. */
export const ThemeContext = createContext<ThemeId>('classic');

/** The line above the page title. */
export function Kicker({ className }: { className: string }) {
  const theme = useContext(ThemeContext);
  return (
    <div className={className}>
      {theme === 'matrix' ? String.raw`C:\Users\duo> наші_фінанси.exe` : 'her ✧ his ✧ ours'}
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
  if (theme === 'retro') return <p className={styles.footer}>₊˚⊹ легких фінансів ⊹˚₊</p>;
  if (theme === 'matrix') return <p className={styles.footer}>-=[ 0x7EA ]=- // end of file</p>;
  return null;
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
 * Decoration inside a "screen" card (the month's totals): Matrix's rotating
 * ASCII globe from pack-list. It stops for reduced motion and in a hidden tab.
 */
export function ScreenArt() {
  const theme = useContext(ThemeContext);
  return theme === 'matrix' ? <Globe /> : null;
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
