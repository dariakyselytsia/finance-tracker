import { missingConfig } from '../../firebase';
import './theme.css';
import styles from './App.module.css';

/** Step 0 placeholder: proves the build, the theme and the Firebase config. */
export default function ClassicApp() {
  return (
    <div className={`classic ${styles.page}`}>
      <main className={styles.container}>
        <header>
          <div className={styles.kicker}>her ✧ his ✧ ours</div>
          <h1 className={styles.h1}>наші фінанси</h1>
        </header>

        {missingConfig.length ? (
          <section className={styles.card} data-ledger="her">
            <h2 className={styles.cardTitle}>Немає конфігу Firebase</h2>
            <p className={styles.cardText}>
              Бракує змінних: <span className={styles.code}>{missingConfig.join(', ')}</span>
            </p>
          </section>
        ) : (
          <section className={styles.card} data-ledger="shared">
            <h2 className={styles.cardTitle}>Каркас готовий</h2>
            <p className={styles.cardText}>Firebase підключено. Далі — вхід через Google.</p>
          </section>
        )}
      </main>
    </div>
  );
}
