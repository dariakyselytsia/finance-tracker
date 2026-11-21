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
            : theme === 'plum'
              ? 'наш простір · ♡ ✧ · гроші на двох'
              : theme === 'sand'
                ? 'пісок і сутінки · гроші на двох'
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
  return (
    <p className={styles.footer} data-decor="footer">
      ₊˚⊹ легких фінансів ⊹˚₊
    </p>
  );
}

/** Sand & Dusk's photos; one is picked at random each time the app opens. */
const SAND_PHOTOS = Object.values(
  import.meta.glob<string>('./themes/backgrounds/*.webp', { eager: true, query: '?url', import: 'default' }),
);

/** Sand & Dusk's background: a landscape under a light veil, with warm glows breathing over it. */
export function SandDecor() {
  const [photo] = useState(() => SAND_PHOTOS[Math.floor(Math.random() * SAND_PHOTOS.length)]);
  return (
    <div aria-hidden="true" className={styles.sand}>
      <div className={styles.sandPhoto} style={{ backgroundImage: `url(${photo})` }} />
      <div className={styles.sandGlow} />
    </div>
  );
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
  // Plum Glass and Sand & Dusk draw theirs in CSS.
  if (theme === 'plum' || theme === 'sand') return null;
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

/** The account button's mark: the person's ♡ or ✧, or Noir's engraved heart. */
export function AccountMark({ mark }: { mark: string }) {
  const theme = useContext(ThemeContext);
  if (theme !== 'noir') return <>{mark}</>;
  return (
    <svg className={styles.noirHeart} viewBox="0 0 24 24" aria-hidden="true">
      {/* Wine, outlined in ink, with an inner line like an engraving and a highlight. */}
      <path
        d="M12 20.5S3.5 15 3.5 9.2A4.4 4.4 0 0 1 12 7a4.4 4.4 0 0 1 8.5 2.2C20.5 15 12 20.5 12 20.5z"
        fill="var(--accent)"
        stroke="#151414"
        strokeWidth="1"
      />
      <path
        d="M12 18.3S5.6 14 5.6 9.6A2.7 2.7 0 0 1 12 9.4a2.7 2.7 0 0 1 6.4.2C18.4 14 12 18.3 12 18.3z"
        fill="none"
        stroke="#fbfaf8"
        strokeOpacity="0.55"
        strokeWidth="0.5"
      />
      <path d="M6.6 9.6a2.4 2.4 0 0 1 2.3-2" fill="none" stroke="#fbfaf8" strokeWidth="0.9" strokeLinecap="round" />
      <path d="M19.5 2.5l.45 1.55 1.55.45-1.55.45-.45 1.55-.45-1.55-1.55-.45 1.55-.45z" fill="#151414" />
    </svg>
  );
}

export type FabKind = 'add' | 'scan' | 'bank';

/** Pixel art for Retro, one string per row: X is a pixel. */
const PIXELS: Record<FabKind, string[]> = {
  add: [
    '...XXX...',
    '...XXX...',
    '...XXX...',
    'XXXXXXXXX',
    'XXXXXXXXX',
    'XXXXXXXXX',
    '...XXX...',
    '...XXX...',
    '...XXX...',
  ],
  scan: [
    '....XXXXX....',
    'XXXXXXXXXXXXX',
    'X...........X',
    'X...XXXXX..XX',
    'X..XX...XX..X',
    'X..X.....X..X',
    'X..XX...XX..X',
    'X...XXXXX...X',
    'X...........X',
    'XXXXXXXXXXXXX',
  ],
  bank: [
    '......X......',
    '....XXXXX....',
    '..XXXXXXXXX..',
    'XXXXXXXXXXXXX',
    '.XX..XXX..XX.',
    '.XX..XXX..XX.',
    '.XX..XXX..XX.',
    '.XX..XXX..XX.',
    '.XXXXXXXXXXX.',
    'XXXXXXXXXXXXX',
  ],
};

function PixelIcon({ rows }: { rows: string[] }) {
  // One path of 1×1 squares, merged into runs per row.
  let d = '';
  rows.forEach((row, y) => {
    for (const m of row.matchAll(/X+/g)) d += `M${m.index} ${y}h${m[0].length}v1h-${m[0].length}z`;
  });
  return (
    <svg className={styles.fabIcon} viewBox={`0 0 ${rows[0].length} ${rows.length}`} shapeRendering="crispEdges">
      <path d={d} fill="currentColor" />
    </svg>
  );
}

/** Line icons: soft and round in Classic, fine engraving with serifs in Noir. */
function LineIcon({ kind, noir }: { kind: FabKind; noir: boolean }) {
  return (
    <svg
      className={styles.fabIcon}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      data-line={noir ? 'ink' : 'soft'}
    >
      {kind === 'add' &&
        (noir ? (
          <path d="M12 4v16M4 12h16M10.5 4h3M10.5 20h3M4 10.5v3M20 10.5v3" />
        ) : (
          <path d="M12 5.5v13M5.5 12h13" />
        ))}
      {kind === 'scan' && (
        <>
          <path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" />
          <circle cx="12" cy="13" r="3.6" />
          {noir ? <circle cx="12" cy="13" r="1.4" /> : <path d="M17.5 10.5h.01" />}
        </>
      )}
      {kind === 'bank' && (
        <>
          <path d="M3 9.5 12 4l9 5.5M4 9.5h16M4 19.5h16" />
          <path d="M6.5 12v5M10.5 12v5M13.5 12v5M17.5 12v5" />
          {noir && <path d="M3 21.5h18M11 7h2" />}
        </>
      )}
    </svg>
  );
}

const TERMINAL: Record<FabKind, string> = { add: '[+]', scan: '[◎]', bank: '[$]' };

/** The icon on a floating button (+, Receipt scan, bank import), drawn the theme's way. */
export function FabIcon({ kind }: { kind: FabKind }) {
  const theme = useContext(ThemeContext);
  if (theme === 'matrix') return <span className={styles.fabText}>{TERMINAL[kind]}</span>;
  if (theme === 'retro') return <PixelIcon rows={PIXELS[kind]} />;
  return <LineIcon kind={kind} noir={theme === 'noir'} />;
}
