import type { ReactNode } from 'react';
import styles from './App.module.css';

/** The page title, with room on the right for the account button. */
export function PageHeader({ actions }: { actions?: ReactNode }) {
  return (
    <header className={styles.header}>
      <div>
        <div className={styles.kicker}>her ✧ his ✧ ours</div>
        <h1 className={styles.h1}>наші фінанси</h1>
      </div>
      {actions && <div className={styles.headerActions}>{actions}</div>}
    </header>
  );
}
