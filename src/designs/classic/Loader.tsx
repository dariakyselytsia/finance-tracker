import { useEffect, useState } from 'react';
import styles from './Loader.module.css';

/**
 * True once the page has been open for `ms`, so the loading screen shows long
 * enough to be seen rather than flashing for a few milliseconds.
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

/** The loading screen: a pink card with a bar that keeps filling up. */
export function Loader() {
  return (
    <div className={styles.splash} role="status" aria-label="Завантаження">
      <div className={styles.card} aria-hidden="true" data-decor="loader">
        <span className={styles.label}>завантаження</span>
        <span className={styles.track}>
          <span className={styles.fill} />
        </span>
      </div>
    </div>
  );
}
