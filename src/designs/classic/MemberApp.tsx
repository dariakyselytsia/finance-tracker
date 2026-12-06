import { useState } from 'react';
import type { Firestore } from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { signOutUser } from '../../auth/useSession';
import { useCategories } from '../../hooks/useCategories';
import { useStoredChoice } from '../../hooks/useStoredChoice';
import type { Person } from '../../data/types';
import { Card } from './Card';
import { CategoriesScreen } from './CategoriesScreen';
import styles from './App.module.css';

type Screen = 'ledger' | 'categories';
const SCREENS: readonly Screen[] = ['ledger', 'categories'];
const SCREEN_LABELS: Record<Screen, string> = { ledger: 'Журнал', categories: 'Категорії' };

export function MemberApp({ db, user, who }: { db: Firestore; user: User; who: Person }) {
  const [screen, setScreen] = useStoredChoice<Screen>('finance:screen', SCREENS, 'ledger');
  const categories = useCategories(db, who);
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <>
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
        <button
          type="button"
          className={styles.account}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((o) => !o)}
          title={user.email ?? undefined}
        >
          {who === 'her' ? '♡' : '✧'}
        </button>
        {menuOpen && (
          <div className={styles.menu}>
            <span className={styles.menuEmail}>{user.email}</span>
            <button type="button" className={styles.button} onClick={() => void signOutUser()}>
              Вийти
            </button>
          </div>
        )}
      </nav>

      {categories.status === 'error' ? (
        <Card ledger={who} title="Не вдалося завантажити Категорії">
          <p className={styles.cardText}>{categories.message}</p>
        </Card>
      ) : categories.status === 'loading' ? (
        <p className={styles.muted}>завантаження…</p>
      ) : screen === 'categories' ? (
        <CategoriesScreen db={db} who={who} categories={categories.categories} />
      ) : (
        <Card ledger={who} title="Журнал">
          <p className={styles.cardText}>Тут будуть Транзакції. Це наступний крок.</p>
        </Card>
      )}
    </>
  );
}
