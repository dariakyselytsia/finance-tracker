import { useModal } from '../../hooks/useModal';
import app from './App.module.css';
import sheet from './Sheet.module.css';
import own from './CategorySheet.module.css';
import styles from './ThemeSheet.module.css';
import { THEME_LABELS, THEMES, type ThemeId } from './themes';
import { Backdrop } from './Backdrop';

/** What each theme's button says under its name. */
const TAGLINES: Record<ThemeId, string> = {
  classic: 'пастельна, ♡ ✧',
  retro: 'вікна, піксельний шрифт, LCD',
  matrix: 'неон, дощ із символів',
  noir: 'папір, чорнило, мереживо',
  plum: 'темне скло, рожево-фіолетові сяйва',
  sand: 'матове скло на фото, пісок і пильна троянда',
};

/** Picks a theme; each button wears the look of its own theme. */
export function ThemeSheet({
  theme,
  onPick,
  onClose,
}: {
  theme: ThemeId;
  onPick: (t: ThemeId) => void;
  onClose: () => void;
}) {
  useModal(onClose);
  return (
    <Backdrop onClose={onClose}>
      <div
        className={`${app.card} ${sheet.sheet}`}
        data-ledger="shared"
        role="dialog"
        aria-modal="true"
        aria-label="Тема"
        onClick={(e) => e.stopPropagation()}
      >
        <div className={sheet.form}>
          <div className={sheet.head}>
            <div>
              <h2 className={own.title}>Тема</h2>
              <p className={own.subtitle}>лише на цьому пристрої</p>
            </div>
            <button type="button" className={sheet.close} aria-label="Закрити" onClick={onClose}>
              ×
            </button>
          </div>
          <div className={styles.list} role="radiogroup" aria-label="Тема">
            {THEMES.map((t) => (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={theme === t}
                className={styles.option}
                data-look={t}
                onClick={() => onPick(t)}
              >
                {t === 'retro' && (
                  <span className={styles.bar} aria-hidden="true">
                    <span className={styles.box}>♡</span>
                    <span className={styles.stripes} />
                    <span className={styles.box}>×</span>
                  </span>
                )}
                {t === 'noir' && <span className={styles.rule} aria-hidden="true" />}
                <span className={styles.name}>
                  {t === 'matrix' && '> '}
                  {THEME_LABELS[t]}
                  {t === 'matrix' && <span className={styles.caret}>_</span>}
                  {(t === 'noir' || t === 'plum') && ' ✦'}
                  {t === 'sand' && <span className={styles.dot} aria-hidden="true" />}
                </span>
                <span className={styles.tagline}>{TAGLINES[t]}</span>
                {theme === t && <span className={styles.check}>✓ обрана</span>}
              </button>
            ))}
          </div>
        </div>
      </div>
    </Backdrop>
  );
}
