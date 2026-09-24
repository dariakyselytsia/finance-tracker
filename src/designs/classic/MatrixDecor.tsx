import styles from './MatrixDecor.module.css';

const GLYPHS = '0123456789abcdefxyz{}[]<>()/\\|=+-*#$%&@!?;:~^_.zł';
const COLS = 28;
const LINES = 60; // per half; each column is doubled for a seamless loop

/** Columns of falling glyphs, from pack-list's matrix design; computed once. */
const columns = (() => {
  let seed = 7;
  const rnd = () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };
  return Array.from({ length: COLS }, () => {
    let s = '';
    for (let i = 0; i < LINES; i++) s += (rnd() < 0.12 ? ' ' : GLYPHS[Math.floor(rnd() * GLYPHS.length)]) + '\n';
    return { text: s + s, dur: `${10 + Math.round(rnd() * 14)}s`, delay: `-${Math.round(rnd() * 20)}s` };
  });
})();

/** The Matrix theme's background: a faint grid, falling glyphs, and CRT scanlines over everything. */
export function MatrixDecor() {
  return (
    <>
      <div aria-hidden="true" className={styles.grid} />
      <div aria-hidden="true" className={styles.rain}>
        {columns.map((c, i) => (
          <div key={i} className={styles.col}>
            <div className={styles.stream} style={{ animationDuration: c.dur, animationDelay: c.delay }}>
              {c.text}
            </div>
          </div>
        ))}
      </div>
      <div aria-hidden="true" className={styles.scanlines} />
      <div aria-hidden="true" className={styles.vignette} />
    </>
  );
}
