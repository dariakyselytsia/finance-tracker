import { useCallback, useState } from 'react';
import type { FirebaseApp } from 'firebase/app';
import type { Firestore } from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { signOutUser } from '../../auth/useSession';
import { useCategories } from '../../hooks/useCategories';
import { useStoredChoice } from '../../hooks/useStoredChoice';
import { useStoredList } from '../../hooks/useStoredList';
import { CURRENCIES, CURRENCY_SIGN } from '../../data/currency';
import { setDisplayCurrency } from '../../data/money';
import { useDisplayCurrency } from '../../hooks/useDisplayCurrency';
import { CurrenciesContext, DisplayContext } from './currencies';
import { CurrencySheet } from './CurrencySheet';
import type { Person } from '../../data/types';
import { Card } from './Card';
import { CategoriesSheet } from './CategoriesSheet';
import { DebtsScreen } from './DebtsScreen';
import { ExportSheet } from './ExportSheet';
import { PageHeader } from './PageHeader';
import { ShoppingScreen } from './ShoppingScreen';
import { PERSON_MARK } from './people';
import { AccountMark } from './ThemeChrome';
import { LedgerScreen } from './LedgerScreen';
import { StatsScreen } from './StatsScreen';
import { Loader } from './Loader';
import { ThemeSheet } from './ThemeSheet';
import { THEME_LABELS, type ThemeId } from './themes';
import styles from './App.module.css';

type Screen = 'ledger' | 'shopping' | 'debts' | 'stats';
const SCREENS: readonly Screen[] = ['ledger', 'shopping', 'debts', 'stats'];
const SCREEN_LABELS: Record<Screen, string> = {
  ledger: 'Журнал',
  shopping: 'Покупки',
  debts: 'Борги',
  stats: 'Статистика',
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
  const [pickingTheme, setPickingTheme] = useState(false);
  const closeThemes = useCallback(() => setPickingTheme(false), []);
  const [currencies, setCurrencies] = useStoredList('finance:currencies', CURRENCIES);
  const [shownIn, shownRate, setShownIn] = useDisplayCurrency();
  // Before anything below renders an amount. Only how amounts look; with no
  // rate yet (offline, first time) they stay in złoty.
  setDisplayCurrency(
    shownIn !== 'PLN' && shownRate.status === 'ready' ? { currency: shownIn, ...shownRate.rate } : null,
  );
  // The Display currency can always be typed in, too.
  const forEntry = shownIn === 'PLN' || currencies.includes(shownIn) ? currencies : [...currencies, shownIn];
  const [pickingCurrencies, setPickingCurrencies] = useState(false);
  const closeCurrencies = useCallback(() => setPickingCurrencies(false), []);
  const [editingCategories, setEditingCategories] = useState(false);
  const closeCategories = useCallback(() => setEditingCategories(false), []);
  const [exporting, setExporting] = useState(false);
  const closeExport = useCallback(() => setExporting(false), []);

  return (
    <CurrenciesContext.Provider value={forEntry}>
      <DisplayContext.Provider value={shownIn}>
        <PageHeader
          actions={
            <div className={styles.accountWrap} data-ledger={who}>
              <button
                type="button"
                className={styles.account}
                data-decor="account"
                aria-expanded={menuOpen}
                aria-label="Акаунт"
                onClick={() => setMenuOpen((o) => !o)}
                title={user.email ?? undefined}
              >
                <AccountMark mark={PERSON_MARK[who]} />
              </button>
              {menuOpen && (
                <div className={styles.menu}>
                  <span className={styles.menuEmail}>{user.email}</span>
                  <button
                    type="button"
                    className={styles.button}
                    onClick={() => {
                      setMenuOpen(false);
                      setPickingTheme(true);
                    }}
                  >
                    Тема: {THEME_LABELS[theme]} →
                  </button>
                  <button
                    type="button"
                    className={styles.button}
                    onClick={() => {
                      setMenuOpen(false);
                      setPickingCurrencies(true);
                    }}
                  >
                    Валюти: {['PLN', ...forEntry].map((c) => CURRENCY_SIGN[c]).join(' ')}
                    {shownIn !== 'PLN' && ` · показ у ${CURRENCY_SIGN[shownIn]}`} →
                  </button>
                  <button
                    type="button"
                    className={styles.button}
                    onClick={() => {
                      setMenuOpen(false);
                      setEditingCategories(true);
                    }}
                  >
                    Категорії →
                  </button>
                  <button
                    type="button"
                    className={styles.button}
                    onClick={() => {
                      setMenuOpen(false);
                      setExporting(true);
                    }}
                  >
                    Експорт і імпорт →
                  </button>
                  <button type="button" className={styles.button} onClick={() => void signOutUser()}>
                    Вийти
                  </button>
                </div>
              )}
            </div>
          }
        />

        <nav className={styles.nav} aria-label="Розділи" data-ledger={who} data-decor="tabs">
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
        ) : screen === 'shopping' ? (
          <ShoppingScreen db={db} who={who} />
        ) : screen === 'debts' ? (
          <DebtsScreen db={db} who={who} />
        ) : screen === 'stats' ? (
          <StatsScreen firebaseApp={firebaseApp} db={db} who={who} categories={categories.categories} />
        ) : (
          <LedgerScreen
            firebaseApp={firebaseApp}
            db={db}
            who={who}
            categories={categories.categories}
            onStats={() => {
              setScreen('stats');
              window.scrollTo({ top: 0 });
            }}
          />
        )}
        {editingCategories && categories.status === 'ready' && (
          <CategoriesSheet db={db} who={who} categories={categories.categories} onClose={closeCategories} />
        )}
        {exporting && categories.status === 'ready' && (
          <ExportSheet
            firebaseApp={firebaseApp}
            db={db}
            who={who}
            categories={categories.categories}
            onClose={closeExport}
          />
        )}
        {pickingCurrencies && (
          <CurrencySheet
            enabled={currencies}
            onChange={setCurrencies}
            shownIn={shownIn}
            shownRate={shownRate}
            onShownIn={setShownIn}
            onClose={closeCurrencies}
          />
        )}
        {pickingTheme && (
          <ThemeSheet
            theme={theme}
            onPick={(t) => {
              setTheme(t);
              setPickingTheme(false);
            }}
            onClose={closeThemes}
          />
        )}
      </DisplayContext.Provider>
    </CurrenciesContext.Provider>
  );
}
