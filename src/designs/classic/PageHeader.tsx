import type { ReactNode } from 'react';
import styles from './App.module.css';
import { HeaderExtra, Kicker } from './ThemeChrome';

/** The page title, with room on the right for the account button. */
export function PageHeader({ actions }: { actions?: ReactNode }) {
  return (
    <header className={styles.header} data-decor="header">
      <div>
        <Kicker className={styles.kicker} />
        <h1 className={styles.h1}>наші фінанси</h1>
        <HeaderExtra />
      </div>
      {actions && <div className={styles.headerActions}>{actions}</div>}
    </header>
  );
}
