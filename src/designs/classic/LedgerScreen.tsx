import { useCallback, useMemo, useState } from 'react';
import type { FirebaseApp } from 'firebase/app';
import type { Firestore } from 'firebase/firestore';
import type { Category } from '../../data/categories';
import { addMonths, dayLabel, monthLabel, monthOf, today, type Month } from '../../data/dates';
import { formatMoney } from '../../data/money';
import {
  categoryBars,
  categoryLedger,
  deductionTest,
  expenseBreakdown,
  groupByDay,
  paidBy,
  totals,
  type Transaction,
  type TransactionDraft,
} from '../../data/transactions';
import { addItem } from '../../data/shopping';
import { deleteTransaction, saveTransaction, type ProductsSave } from '../../data/transactionStore';
import type { BankRow } from '../../data/bank';
import { rememberTag } from '../../data/categoryStore';
import { rowsFromQuick } from '../../data/quickEntry';
import type { LedgerId, Person } from '../../data/types';
import { depositLedger, openTotal } from '../../data/deposits';
import { useDeposits } from '../../hooks/useDeposits';
import { useMonthTransactions } from '../../hooks/useMonthTransactions';
import { useStoredChoice } from '../../hooks/useStoredChoice';
import { PERSON_MARK } from './people';
import { CategorySheet } from './CategorySheet';
import { ExpenseLines } from './ExpenseLines';
import { DepositsSheet } from './DepositsSheet';
import { OriginalAmount } from './OriginalAmount';
import { OverviewCards } from './OverviewCard';
import { StoryEntry, StorySheet, storyMonth } from './StorySheet';
import { festiveYear, YearEntry } from './year/YearEntry';
import { FabIcon, ScreenArt } from './ThemeChrome';
import { OverviewSheet } from './OverviewSheet';
import { ReceiptSheet } from './ReceiptSheet';
import { SearchSheet } from './SearchSheet';
import { BankSheet } from './BankSheet';
import { ScanSheet } from './ScanSheet';
import { TransactionSheet, whoseLabel } from './TransactionSheet';
import app from './App.module.css';
import styles from './Ledger.module.css';
import { DisplayRateNote } from './DisplayRateNote';
import { IncomeBreakdown, TagPill } from './Deductions';

interface Props {
  firebaseApp: FirebaseApp;
  db: Firestore;
  who: Person;
  categories: Category[];
  /** Leads to the «Статистика» tab. */
  onStats: () => void;
}

/** `quick` is the quick entry's text, when coming back to change it. */
type Editing = { tx: Transaction | null; quick?: string } | null;
type CategoryRef = { ledger: LedgerId; id: string };

const signed = (g: number) => `${g < 0 ? '−' : g > 0 ? '+' : ''}${formatMoney(Math.abs(g))}`;

/** One Ledger, one month at a time: your own or the shared one. */
export function LedgerScreen({ firebaseApp, db, who, categories, onStats }: Props) {
  const [ledger, setLedger] = useStoredChoice<LedgerId>('finance:ledger', [who, 'shared'], who);
  const [month, setMonth] = useState<Month>(() => monthOf(today()));
  const [hideShared, setHideShared] = useState(false);
  const [editing, setEditing] = useState<Editing>(null);
  const [error, setError] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [importing, setImporting] = useState(false);
  const closeImport = useCallback(() => setImporting(false), []);
  /** Several entries typed or said at once, being reviewed. */
  const [quick, setQuick] = useState<{ rows: BankRow[]; missing: string[]; text: string } | null>(null);
  const closeQuick = useCallback(() => setQuick(null), []);
  const [searching, setSearching] = useState(false);
  const closeSearch = useCallback(() => setSearching(false), []);
  const [showDeposits, setShowDeposits] = useState(false);
  const [showOverview, setShowOverview] = useState(false);
  const closeOverview = useCallback(() => setShowOverview(false), []);
  const [story, setStory] = useState<Month | null>(null);
  // Bumped when a story sheet closes, so the entry shows a story just made.
  const [storyVersion, setStoryVersion] = useState(0);
  const closeStory = useCallback(() => {
    setStory(null);
    setStoryVersion((v) => v + 1);
  }, []);
  const [openReceipt, setOpenReceipt] = useState<string | null>(null);
  // Expenses from a Receipt expand in place to show their lines.
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const toggleExpanded = (id: string) =>
    setExpanded((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const closeReceipt = useCallback(() => setOpenReceipt(null), []);
  const closeDeposits = useCallback(() => setShowDeposits(false), []);
  const deposits = useDeposits(db, who).filter((d) => depositLedger(d) === ledger);
  const depositsOpen = openTotal(deposits);
  const closeScan = useCallback(() => setScanning(false), []);
  // A bar can hold a personal and a shared Category; the sheet switches between them.
  const [openCat, setOpenCat] = useState<{ ledger: LedgerId; id: string; pair: CategoryRef[] } | null>(null);
  const state = useMonthTransactions(db, ledger, month);
  const openCategory = openCat && categories.find((c) => c.ledger === openCat.ledger && c.id === openCat.id);
  const closeCategory = useCallback(() => setOpenCat(null), []);
  const isShared = ledger === 'shared';

  const tagsOf = (id: string) => categories.find((c) => c.ledger === who && c.id === id)?.tags ?? [];
  const nameOf = (l: LedgerId, id: string) =>
    categories.find((c) => c.ledger === l && c.id === id)?.name ?? 'Без категорії';

  const write = (p: Promise<void>) =>
    p.catch((err: unknown) => setError(`Не вдалося зберегти: ${err instanceof Error ? err.message : String(err)}`));

  const close = useCallback(() => setEditing(null), []);

  function save(draft: TransactionDraft, products: ProductsSave | null) {
    const tx = editing?.tx ?? null;
    // A split Expense's Debt is described by its Category and note.
    const debtNote = [nameOf(draft.shared ? 'shared' : who, draft.categoryId), draft.note.trim()]
      .filter(Boolean)
      .join(' · ');
    const category = categories.find((c) => c.ledger === who && c.id === draft.categoryId);
    if (category?.deduction && draft.tag.trim() && !draft.shared)
      void rememberTag(db, category, draft.tag.trim())?.catch(() => {});
    saveTransaction(db, who, tx, draft, debtNote, products).then(
      ({ warning, saved }) => {
        if (warning) setError(warning);
        void write(saved);
      },
      (err: unknown) => setError(`Не вдалося зберегти: ${err instanceof Error ? err.message : String(err)}`),
    );
    setEditing(null);
    // Follow the Transaction if it was dated into another month.
    setMonth(monthOf(draft.date));
  }

  /**
   * Rows of a day. In a personal Ledger, the Expenses one Receipt made for the
   * same Category (its personal and its shared part) show as one row; the
   * lines inside say which is which.
   */
  function rowsOf(dayTxs: Transaction[]): { key: string; txs: Transaction[] }[] {
    const rows: { key: string; txs: Transaction[] }[] = [];
    const byKey = new Map<string, { key: string; txs: Transaction[] }>();
    for (const t of dayTxs) {
      const groupKey = !isShared && t.receiptId ? `${t.receiptId}|${nameOf(categoryLedger(t), t.categoryId)}` : t.id;
      const row = byKey.get(groupKey);
      if (row) row.txs.push(t);
      else {
        const fresh = { key: groupKey, txs: [t] };
        byKey.set(groupKey, fresh);
        rows.push(fresh);
      }
    }
    return rows;
  }

  const all = state.status === 'ready' ? state.transactions : [];
  const txs = !isShared && hideShared ? all.filter((t) => !t.shared) : all;
  // Taxes and the like are taken from income, not spent: out of expenses and the bars.
  const isDeduction = useMemo(() => deductionTest(categories), [categories]);
  const sum = totals(txs, isDeduction);
  const paid = paidBy(txs);
  const bars = categoryBars(expenseBreakdown(txs.filter((t) => !isDeduction(t))), nameOf);

  return (
    <div className={styles.screen} data-ledger={ledger}>
      <div className={styles.toolbar}>
        <div className={styles.switch} role="group" aria-label="Журнал" data-decor="switch">
          {([who, 'shared'] as const).map((l) => (
            <button
              key={l}
              type="button"
              className={styles.switchBtn}
              data-ledger={l}
              aria-pressed={ledger === l}
              onClick={() => setLedger(l)}
            >
              {l === 'shared' ? 'Спільний' : 'Мій'}
            </button>
          ))}
        </div>
        {!isShared && (
          <button
            type="button"
            className={styles.filter}
            data-decor="chip"
            aria-pressed={hideShared}
            onClick={() => setHideShared(!hideShared)}
          >
            {hideShared ? '✓ ' : ''}без спільних
          </button>
        )}
        <button
          type="button"
          className={`${styles.filter} ${styles.searchBtn}`}
          data-decor="chip"
          aria-label="Пошук"
          title="Пошук у всіх місяцях"
          onClick={() => setSearching(true)}
        >
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <circle cx="8.5" cy="8.5" r="5.5" />
            <path d="M12.6 12.6 17 17" />
          </svg>
        </button>
      </div>

      {searching && (
        <SearchSheet
          db={db}
          who={who}
          categories={categories}
          // Opens over the search, which stays underneath.
          onOpen={(hit) => {
            if (hit.receiptId) setOpenReceipt(hit.receiptId);
            else if (hit.tx) setEditing({ tx: hit.tx });
          }}
          onClose={closeSearch}
        />
      )}

      <div className={styles.monthBar}>
        <button
          type="button"
          className={styles.arrow}
          aria-label="Попередній місяць"
          onClick={() => setMonth(addMonths(month, -1))}
        >
          ←
        </button>
        <h2 className={styles.month} data-decor="month">
          {monthLabel(month)}
        </h2>
        <button
          type="button"
          className={styles.arrow}
          aria-label="Наступний місяць"
          onClick={() => setMonth(addMonths(month, 1))}
        >
          →
        </button>
      </div>

      {error && (
        <div className={styles.error} role="alert">
          <span>{error}</span>
          <button type="button" className={styles.dismiss} aria-label="Закрити" onClick={() => setError(null)}>
            ×
          </button>
        </div>
      )}

      {state.status === 'error' ? (
        <section className={app.card} data-ledger={ledger}>
          <h2 className={app.cardTitle}>Не вдалося завантажити Транзакції</h2>
          <p className={app.cardText}>{state.message}</p>
        </section>
      ) : (
        <div className={styles.grid}>
          <div className={styles.side}>
            <section
              className={`${app.card} ${styles.totals}`}
              data-ledger={ledger}
              data-decor="screen"
              aria-label="Підсумки місяця"
            >
              {isShared ? (
                <>
                  <Stat label="Спільні витрати" value={formatMoney(sum.expenses)} />
                  <Stat label={`${PERSON_MARK.her} платила`} value={formatMoney(paid.her)} />
                  <Stat label={`${PERSON_MARK.his} платив`} value={formatMoney(paid.his)} />
                </>
              ) : (
                <>
                  <Stat label="Витрати" value={formatMoney(sum.expenses)} />
                  <Stat label="Доходи" value={formatMoney(sum.income)} />
                  {sum.deductions.length > 0 && (
                    <div>
                      <IncomeBreakdown gross={sum.gross} deductions={sum.deductions} nameOf={(id) => nameOf(who, id)} />
                    </div>
                  )}
                  <Stat label="Різниця" value={signed(sum.balance)} tone={sum.balance < 0 ? 'minus' : 'plus'} />
                </>
              )}
              <ScreenArt
                ticker={
                  isShared
                    ? `✧ ${monthLabel(month)} ✦ спільні ${formatMoney(sum.expenses)}`
                    : `♡ ${monthLabel(month)} ✦ витрати ${formatMoney(sum.expenses)} ✦ доходи ${formatMoney(sum.income)}`
                }
              />
            </section>
            <DisplayRateNote />

            {deposits.length > 0 && (
              <button
                type="button"
                className={`${app.card} ${styles.depositsCard}`}
                data-ledger={ledger}
                onClick={() => setShowDeposits(true)}
              >
                <span className={styles.statLabel}>Кауції · чекає повернення</span>
                <span className={styles.statValue}>{formatMoney(depositsOpen)}</span>
              </button>
            )}

            {bars.length > 0 && (
              <section className={app.card} data-ledger={ledger}>
                <h2 className={app.cardTitle}>Витрати за Категоріями</h2>
                <ul className={styles.bars}>
                  {bars.map((b) => {
                    const parts = [b.personal, b.shared].filter((p) => p !== null);
                    const first = parts[0];
                    const both = b.personal !== null && b.shared !== null;
                    return (
                      <li key={b.key}>
                        <button
                          type="button"
                          className={styles.bar}
                          title="Усі Транзакції цієї Категорії"
                          onClick={() =>
                            setOpenCat({
                              ledger: first.ledger,
                              id: first.categoryId,
                              pair: both ? parts.map((p) => ({ ledger: p.ledger, id: p.categoryId })) : [],
                            })
                          }
                        >
                          <span className={styles.barName}>
                            {nameOf(first.ledger, first.categoryId)}
                            {!isShared && !b.personal && <span className={styles.badge}>спільна</span>}
                          </span>
                          <span className={styles.barAmount}>
                            {formatMoney(b.amount)}{' '}
                            <span className={styles.barShare}>{Math.round(b.share * 100)}%</span>
                          </span>
                          <span className={styles.track} aria-hidden="true">
                            <span className={styles.fills} style={{ width: `${Math.max(b.share * 100, 2)}%` }}>
                              {parts.map((p) => (
                                <span
                                  key={p.ledger}
                                  className={styles.fill}
                                  data-shared={!isShared && p.ledger === 'shared'}
                                  style={{ flexGrow: p.amount }}
                                />
                              ))}
                            </span>
                          </span>
                          {both && b.personal && b.shared && (
                            <span className={styles.barParts}>
                              <span>особисті {formatMoney(b.personal.amount)}</span> ·{' '}
                              <span>спільні {formatMoney(b.shared.amount)}</span>
                            </span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}

            {festiveYear() !== null && (
              <YearEntry key={ledger} db={db} who={who} ledger={ledger} year={festiveYear()!} categories={categories} />
            )}
            {storyMonth(month) && (
              <StoryEntry
                key={`${ledger}/${storyMonth(month)}/${storyVersion}`}
                db={db}
                ledger={ledger}
                month={storyMonth(month)!}
                onOpen={() => setStory(storyMonth(month))}
              />
            )}
            <OverviewCards
              db={db}
              ledger={ledger}
              end={month}
              hideShared={!isShared && hideShared}
              categories={categories}
              onOpen={() => setShowOverview(true)}
              onStats={onStats}
            />
          </div>

          <div className={styles.days}>
            {state.status === 'loading' ? (
              <p className={app.muted}>завантаження…</p>
            ) : txs.length === 0 ? (
              <section className={app.card} data-ledger={ledger}>
                <p className={app.cardText}>
                  {isShared
                    ? 'У цьому місяці ще немає Спільних витрат. Натисни «+», щоб додати.'
                    : 'У цьому місяці ще немає Транзакцій. Натисни «+», щоб додати першу.'}
                </p>
              </section>
            ) : (
              groupByDay(txs).map((day) => (
                <section key={day.date} className={`${app.card} ${styles.day}`} data-ledger={ledger}>
                  <h3 className={styles.dayHead}>
                    <span>{dayLabel(day.date)}</span>
                    <span className={styles.dayBalance}>{signed(day.balance)}</span>
                  </h3>
                  <ul className={styles.txList}>
                    {rowsOf(day.transactions).map((row) => {
                      const t = row.txs[0];
                      const amount = row.txs.reduce((sum, x) => sum + x.amount, 0);
                      const sharedCount = row.txs.filter((x) => x.shared).length;
                      const receiptTxs = row.txs.filter(
                        (x): x is Transaction & { receiptId: string } => x.receiptId !== null,
                      );
                      return (
                        <li key={row.key}>
                          <button
                            type="button"
                            className={styles.tx}
                            data-kind={t.kind}
                            aria-expanded={t.receiptId ? expanded.has(row.key) : undefined}
                            onClick={() => (t.receiptId ? toggleExpanded(row.key) : setEditing({ tx: t }))}
                          >
                            {t.receiptId && (
                              <svg className={styles.chevron} viewBox="0 0 16 16" aria-hidden="true">
                                <path d="M6 3.5 10.5 8 6 12.5" />
                              </svg>
                            )}
                            {isShared && (
                              <span
                                className={styles.payer}
                                data-person={t.owner}
                                title={t.owner === 'her' ? 'платила вона' : 'платив він'}
                              >
                                {PERSON_MARK[t.owner]}
                              </span>
                            )}
                            <span className={styles.txMain}>
                              <span className={styles.txCategory}>
                                {nameOf(categoryLedger(t), t.categoryId)}
                                {t.tag && <TagPill tag={t.tag} known={tagsOf(t.categoryId)} />}
                                {row.txs.length > 1 ? (
                                  // Personal and shared parts of one Receipt's Category, shown together.
                                  sharedCount > 0 && <span className={styles.badge}>частково спільна</span>
                                ) : t.split !== 'none' ? (
                                  <span className={styles.badge}>{whoseLabel(t.split, t.owner)}</span>
                                ) : (
                                  !isShared && t.shared && <span className={styles.badge}>спільна</span>
                                )}
                              </span>
                              {t.note && <span className={styles.txNote}>{t.note}</span>}
                            </span>
                            <span className={styles.txAmount} data-kind={t.kind}>
                              {t.kind === 'expense' ? '−' : '+'}
                              {formatMoney(amount)}
                              {row.txs.length === 1 && (
                                <OriginalAmount original={t.original} className={styles.txOriginal} />
                              )}
                            </span>
                            {row.txs.some((x) => x.pending) && (
                              <span className={styles.pending} title="Ще не синхронізовано">
                                ⟳
                              </span>
                            )}
                          </button>
                          {t.receiptId && expanded.has(row.key) && (
                            <ExpenseLines
                              db={db}
                              who={who}
                              txs={receiptTxs}
                              onOpenReceipt={() => t.receiptId && setOpenReceipt(t.receiptId)}
                              onEditNote={row.txs.length === 1 ? () => setEditing({ tx: t }) : undefined}
                              onError={setError}
                            />
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))
            )}
          </div>
        </div>
      )}

      <div className={styles.fabs}>
        <button
          type="button"
          className={styles.fabSmall}
          data-decor="fab"
          data-fab="bank"
          aria-label="Витрати з банку"
          onClick={() => setImporting(true)}
        >
          <FabIcon kind="bank" />
        </button>
        <button
          type="button"
          className={styles.fabSmall}
          data-decor="fab"
          data-fab="scan"
          aria-label="Сканувати Чек"
          onClick={() => setScanning(true)}
        >
          <FabIcon kind="scan" />
        </button>
        <button
          type="button"
          className={styles.fab}
          data-decor="fab"
          data-fab="add"
          aria-label={isShared ? 'Додати Спільну витрату' : 'Додати Транзакцію'}
          onClick={() => setEditing({ tx: null })}
        >
          <FabIcon kind="add" />
        </button>
      </div>

      {scanning && (
        <ScanSheet
          firebaseApp={firebaseApp}
          db={db}
          who={who}
          categories={categories}
          startLedger={ledger}
          onSaved={(date) => {
            setScanning(false);
            setMonth(monthOf(date));
          }}
          onClose={closeScan}
          onError={setError}
        />
      )}

      {importing && (
        <BankSheet
          firebaseApp={firebaseApp}
          db={db}
          who={who}
          categories={categories}
          startLedger={ledger}
          onSaved={(date) => {
            setImporting(false);
            setMonth(monthOf(date));
          }}
          onClose={closeImport}
          onError={setError}
        />
      )}

      {quick && (
        <BankSheet
          firebaseApp={firebaseApp}
          db={db}
          who={who}
          categories={categories}
          startLedger={ledger}
          quick={{
            ...quick,
            onBack: () => {
              setQuick(null);
              setEditing({ tx: null, quick: quick.text });
            },
          }}
          onSaved={(date) => {
            setQuick(null);
            setMonth(monthOf(date));
          }}
          onClose={closeQuick}
          onError={setError}
        />
      )}

      {editing && (
        <TransactionSheet
          firebaseApp={firebaseApp}
          db={db}
          who={who}
          categories={categories}
          transaction={editing.tx}
          startShared={isShared}
          quickText={editing.quick}
          onSeveral={(items, text) => {
            setEditing(null);
            setQuick({ ...rowsFromQuick(items, who), text });
          }}
          onSave={save}
          onDelete={() => {
            if (editing.tx) write(deleteTransaction(db, editing.tx));
            setEditing(null);
          }}
          onClose={close}
          onAddToShopping={(text) =>
            void addItem(db, text, '').catch((err: unknown) =>
              setError(`Не вдалося додати в Список покупок: ${err instanceof Error ? err.message : String(err)}`),
            )
          }
          onOpenReceipt={(id) => {
            setEditing(null);
            setOpenReceipt(id);
          }}
        />
      )}

      {openReceipt && (
        <ReceiptSheet
          db={db}
          who={who}
          receiptId={openReceipt}
          categories={categories}
          onSaved={(date) => {
            setOpenReceipt(null);
            setMonth(monthOf(date));
          }}
          onClose={closeReceipt}
          onError={setError}
        />
      )}

      {showDeposits && (
        <DepositsSheet
          db={db}
          who={who}
          ledger={ledger}
          deposits={deposits}
          onClose={closeDeposits}
          onError={setError}
        />
      )}

      {story && (
        <StorySheet
          firebaseApp={firebaseApp}
          db={db}
          who={who}
          ledger={ledger}
          month={story}
          categories={categories}
          onClose={closeStory}
        />
      )}

      {showOverview && (
        <OverviewSheet
          db={db}
          ledger={ledger}
          end={month}
          hideShared={!isShared && hideShared}
          categories={categories}
          // Opens over the Overview, which stays underneath.
          onOpenCategory={(refs) =>
            setOpenCat({ ledger: refs[0].ledger, id: refs[0].id, pair: refs.length > 1 ? refs : [] })
          }
          onClose={closeOverview}
        />
      )}

      {openCat && openCategory && (
        <CategorySheet
          db={db}
          who={who}
          key={`${openCategory.ledger}/${openCategory.id}`}
          category={openCategory}
          pair={openCat.pair
            .map((r) => categories.find((c) => c.ledger === r.ledger && c.id === r.id))
            .filter((c) => c !== undefined)}
          onSwitch={(c) => setOpenCat({ ...openCat, ledger: c.ledger, id: c.id })}
          onOpenReceipt={(id) => {
            setOpenCat(null);
            setOpenReceipt(id);
          }}
          categories={categories}
          onClose={closeCategory}
          onError={setError}
        />
      )}
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: 'plus' | 'minus' }) {
  return (
    <div className={styles.stat}>
      <span className={styles.statLabel}>{label}</span>
      <span className={styles.statValue} data-tone={tone}>
        {value}
      </span>
    </div>
  );
}
