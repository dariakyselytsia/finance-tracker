import sprite from './themes/noir/sprite.svg?raw';
import lily from './themes/noir/lily.webp';
import lilies from './themes/noir/lilies.webp';
import flourish from './themes/noir/flourish.webp';
import swans from './themes/noir/swans.webp';
import cherries from './themes/noir/cherries.webp';
import stars from './themes/noir/stars.webp';
import planet from './themes/noir/planet.webp';
import styles from './NoirDecor.module.css';

// The sprite comes hidden with display:none, which in some browsers also
// switches off the patterns and masks its symbols draw with; keep it in the
// page at zero size instead.
const spriteMarkup = sprite.replace('style="display:none"', 'width="0" height="0" style="position:absolute"');

/** Ink illustrations (white made transparent), placed around the page. */
const ART: { src: string; className: string }[] = [
  { src: lily, className: styles.lily },
  { src: flourish, className: styles.flourish },
  { src: lilies, className: styles.lilies },
  { src: cherries, className: styles.cherries },
  { src: swans, className: styles.swans },
  { src: planet, className: styles.planet },
  { src: stars, className: styles.stars1 },
  { src: stars, className: styles.stars2 },
];

/** Small drawn symbols from the sprite. */
const SYMBOLS: { id: string; className: string }[] = [
  { id: 'orbit', className: styles.orbit },
  { id: 'burst', className: styles.burst1 },
  { id: 'burst', className: styles.burst2 },
  { id: 'daisy', className: styles.daisy },
  { id: 'sparkHT', className: styles.spark1 },
  { id: 'spark', className: styles.spark2 },
  { id: 'sparkThin', className: styles.spark3 },
  { id: 'spark', className: styles.spark4 },
];

/** Noir's paper: ink illustrations, stars and words in the margins, fixed behind the page. */
export function NoirDecor() {
  return (
    <div aria-hidden="true" className={styles.layer}>
      <div dangerouslySetInnerHTML={{ __html: spriteMarkup }} />
      {ART.map((a, i) => (
        <img key={i} src={a.src} alt="" className={`${styles.art} ${a.className}`} decoding="async" />
      ))}
      {SYMBOLS.map((p, i) => (
        <svg key={i} className={`${styles.piece} ${p.className}`}>
          <use href={`#${p.id}`} />
        </svg>
      ))}
      <span className={`${styles.vtext} ${styles.vLeft}`}>наші фінанси — щоденник на двох — vol. 1</span>
      <span className={`${styles.vtext} ${styles.vRight}`}>♡ her — ✧ his — ours</span>
    </div>
  );
}

/** The cherries, white, for the dark panel of the month's totals. */
export const noirCherries = cherries;
