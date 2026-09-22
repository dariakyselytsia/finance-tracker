import { useState } from 'react';
import type { FirebaseApp } from 'firebase/app';
import type { Firestore } from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { signOutUser } from '../../auth/useSession';
import { useCategories } from '../../hooks/useCategories';
import { useStoredChoice } from '../../hooks/useStoredChoice';
import type { Person } from '../../data/types';
import { Card } from './Card';
import { CategoriesScreen } from './CategoriesScreen';
import { DebtsScreen } from './DebtsScreen';
import { PageHeader } from './PageHeader';
import { ShoppingScreen } from './ShoppingScreen';
import { PERSON_MARK } from './people';
import { LedgerScreen } from './LedgerScreen';
import { Loader } from './Loader';
import { THEME_LABELS, THEMES, type ThemeId } from './themes';
import styles from './App.module.css';

type Screen = 'ledger' | 'categories' | 'debts' | 'shopping';
const SCREENS: readonly Screen[] = ['ledger', 'shopping', 'debts', 'categories'];
const SCREEN_LABELS: Record<Screen, string> = {
  ledger: 'Журнал',
  categories: 'Категорії',
  debts: 'Борги',
  shopping: 'Покупки',
};

export function MemberApp({
  firebaseApp,
  db,
  user,
  who,
  theme,
  setTheme,
}: {
  firebaseApp: FirebaseApp;
  db: Firestore;
  user: User;
  who: Person;
  theme: ThemeId;
  setTheme: (t: ThemeId) => void;
}) {
  const [screen, setScreen] = useStoredChoice<Screen>('finance:screen', SCREENS, 'ledger');
  const categories = useCategories(db, who);
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <>
      <PageHeader
        actions={
          <div className={styles.accountWrap} data-ledger={who}>
            <button
              type="button"
              className={styles.account}
              aria-expanded={menuOpen}
              aria-label="Акаунт"
              onClick={() => setMenuOpen((o) => !o)}
              title={user.email ?? undefined}
            >
              {PERSON_MARK[who]}
            </button>
            {menuOpen && (
              <div className={styles.menu}>
                <span className={styles.menuEmail}>{user.email}</span>
                <div className={styles.themes} role="radiogroup" aria-label="Тема">
                  <span className={styles.menuLabel}>Тема</span>
                  {THEMES.map((t) => (
                    <button
                      key={t}
                      type="button"
                      role="radio"
                      aria-checked={theme === t}
                      className={styles.themeBtn}
                      onClick={() => setTheme(t)}
                    >
                      {THEME_LABELS[t]}
                    </button>
                  ))}
                </div>
                <button type="button" className={styles.button} onClick={() => void signOutUser()}>
                  Вийти
                </button>
              </div>
            )}
          </div>
        }
      />

      <nav className={styles.nav} aria-label="Розділи" data-ledger={who}>
        <div className={styles.tabs} role="tablist">
          {SCREENS.map((s) => (
            <button
              key={s}
              type="button"
              role="tab"
              aria-selected={screen === s}
              className={styles.tab}
              onClick={() => setScreen(s)}
            >
              {SCREEN_LABELS[s]}
            </button>
          ))}
        </div>
      </nav>

      {categories.status === 'error' ? (
        <Card ledger={who} title="Не вдалося завантажити Категорії">
          <p className={styles.cardText}>{categories.message}</p>
        </Card>
      ) : categories.status === 'loading' ? (
        <Loader />
      ) : screen === 'categories' ? (
        <CategoriesScreen db={db} who={who} categories={categories.categories} />
      ) : screen === 'shopping' ? (
        <ShoppingScreen db={db} />
      ) : screen === 'debts' ? (
        <DebtsScreen db={db} who={who} />
      ) : (
        <LedgerScreen firebaseApp={firebaseApp} db={db} who={who} categories={categories.categories} />
      )}
    </>
  );
}
