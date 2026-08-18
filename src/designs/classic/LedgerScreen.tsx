import { useCallback, useState } from 'react';
import type { FirebaseApp } from 'firebase/app';
import type { Firestore } from 'firebase/firestore';
import type { Category } from '../../data/categories';
import { addMonths, dayLabel, monthLabel, monthOf, today, type Month } from '../../data/dates';
import { formatMoney } from '../../data/money';
import {
  categoryLedger,
  expenseBreakdown,
  groupByDay,
  paidBy,
  totals,
  type Transaction,
  type TransactionDraft,
} from '../../data/transactions';
import { addItem } from '../../data/shopping';
import { deleteTransaction, saveTransaction } from '../../data/transactionStore';
import type { LedgerId, Person } from '../../data/types';
import { depositLedger, openTotal } from '../../data/deposits';
import { useDeposits } from '../../hooks/useDeposits';
import { useMonthTransactions } from '../../hooks/useMonthTransactions';
import { useStoredChoice } from '../../hooks/useStoredChoice';
import { PERSON_MARK } from './people';
import { CategorySheet } from './CategorySheet';
import { ExpenseLines } from './ExpenseLines';
import { DepositsSheet } from './DepositsSheet';
import { ReceiptSheet } from './ReceiptSheet';
import { ScanSheet } from './ScanSheet';
import { TransactionSheet, whoseLabel } from './TransactionSheet';
import app from './App.module.css';
import styles from './Ledger.module.css';

interface Props {
  firebaseApp: FirebaseApp;
  db: Firestore;
  who: Person;
  categories: Category[];
}

type Editing = { tx: Transaction | null } | null;

const signed = (g: number) => `${g < 0 ? '−' : g > 0 ? '+' : ''}${formatMoney(Math.abs(g))}`;

/** One Ledger, one month at a time: your own or the shared one. */
export function LedgerScreen({ firebaseApp, db, who, categories }: Props) {
  const [ledger, setLedger] = useStoredChoice<LedgerId>('finance:ledger', [who, 'shared'], who);
  const [month, setMonth] = useState<Month>(() => monthOf(today()));
  const [hideShared, setHideShared] = useState(false);
  const [editing, setEditing] = useState<Editing>(null);
  const [error, setError] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [showDeposits, setShowDeposits] = useState(false);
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
  const [openCat, setOpenCat] = useState<{ ledger: LedgerId; id: string } | null>(null);
  const state = useMonthTransactions(db, ledger, month);
  const openCategory = openCat && categories.find((c) => c.ledger === openCat.ledger && c.id === openCat.id);
  const closeCategory = useCallback(() => setOpenCat(null), []);
  const isShared = ledger === 'shared';

  const nameOf = (l: LedgerId, id: string) =>
    categories.find((c) => c.ledger === l && c.id === id)?.name ?? 'Без категорії';

  const write = (p: Promise<void>) =>
    p.catch((err: unknown) => setError(`Не вдалося зберегти: ${err instanceof Error ? err.message : String(err)}`));

  const close = useCallback(() => setEditing(null), []);

  function save(draft: TransactionDraft) {
    const tx = editing?.tx ?? null;
    // A split Expense's Debt is described by its Category and note.
    const debtNote = [nameOf(draft.shared ? 'shared' : who, draft.categoryId), draft.note.trim()]
      .filter(Boolean)
      .join(' · ');
    saveTransaction(db, who, tx, draft, debtNote).then(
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

  const all = state.status === 'ready' ? state.transactions : [];
  const txs = !isShared && hideShared ? all.filter((t) => !t.shared) : all;
  const sum = totals(txs);
  const paid = paidBy(txs);
  const breakdown = expenseBreakdown(txs);

  return (
    <div className={styles.screen} data-ledger={ledger}>
      <div className={styles.toolbar}>
        <div className={styles.switch} role="group" aria-label="Журнал">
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
            aria-pressed={hideShared}
            onClick={() => setHideShared(!hideShared)}
          >
            {hideShared ? '✓ ' : ''}без спільних
          </button>
        )}
      </div>

      <div className={styles.monthBar}>
        <button
          type="button"
          className={styles.arrow}
          aria-label="Попередній місяць"
          onClick={() => setMonth(addMonths(month, -1))}
        >
          ←
        </button>
        <h2 className={styles.month}>{monthLabel(month)}</h2>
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
            <section className={`${app.card} ${styles.totals}`} data-ledger={ledger} aria-label="Підсумки місяця">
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
                  <Stat label="Різниця" value={signed(sum.balance)} tone={sum.balance < 0 ? 'minus' : 'plus'} />
                </>
              )}
            </section>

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

            {breakdown.length > 0 && (
              <section className={app.card} data-ledger={ledger}>
                <h2 className={app.cardTitle}>Витрати за Категоріями</h2>
                <ul className={styles.bars}>
                  {breakdown.map((b) => (
                    <li key={`${b.ledger}/${b.categoryId}`}>
                      <button
                        type="button"
                        className={styles.bar}
                        title="Усі Транзакції цієї Категорії"
                        onClick={() => setOpenCat({ ledger: b.ledger, id: b.categoryId })}
                      >
                        <span className={styles.barName}>
                          {nameOf(b.ledger, b.categoryId)}
                          {!isShared && b.ledger === 'shared' && <span className={styles.badge}>спільна</span>}
                        </span>
                        <span className={styles.barAmount}>
                          {formatMoney(b.amount)} <span className={styles.barShare}>{Math.round(b.share * 100)}%</span>
                        </span>
                        <span className={styles.track} aria-hidden="true">
                          <span className={styles.fill} style={{ width: `${Math.max(b.share * 100, 2)}%` }} />
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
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
                    {day.transactions.map((t) => (
                      <li key={t.id}>
                        <button
                          type="button"
                          className={styles.tx}
                          aria-expanded={t.receiptId ? expanded.has(t.id) : undefined}
                          onClick={() => (t.receiptId ? toggleExpanded(t.id) : setEditing({ tx: t }))}
                        >
                          {t.receiptId && (
                            <span className={styles.chevron} aria-hidden="true">
                              ▸
                            </span>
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
                              {t.split !== 'none' ? (
                                <span className={styles.badge}>{whoseLabel(t.split, t.owner)}</span>
                              ) : (
                                !isShared && t.shared && <span className={styles.badge}>спільна</span>
                              )}
                            </span>
                            {t.note && <span className={styles.txNote}>{t.note}</span>}
                          </span>
                          <span className={styles.txAmount} data-kind={t.kind}>
                            {t.kind === 'expense' ? '−' : '+'}
                            {formatMoney(t.amount)}
                          </span>
                          {t.pending && (
                            <span className={styles.pending} title="Ще не синхронізовано">
                              ⟳
                            </span>
                          )}
                        </button>
                        {t.receiptId && expanded.has(t.id) && (
                          <ExpenseLines
                            db={db}
                            who={who}
                            tx={{ ...t, receiptId: t.receiptId }}
                            onOpenReceipt={() => t.receiptId && setOpenReceipt(t.receiptId)}
                            onEditNote={() => setEditing({ tx: t })}
                            onError={setError}
                          />
                        )}
                      </li>
                    ))}
                  </ul>
                </section>
              ))
            )}
          </div>
        </div>
      )}

      <div className={styles.fabs}>
        <button type="button" className={styles.fabSmall} aria-label="Сканувати Чек" onClick={() => setScanning(true)}>
          📷
        </button>
        <button
          type="button"
          className={styles.fab}
          aria-label={isShared ? 'Додати Спільну витрату' : 'Додати Транзакцію'}
          onClick={() => setEditing({ tx: null })}
        >
          +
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

      {editing && (
        <TransactionSheet
          who={who}
          categories={categories}
          transaction={editing.tx}
          startShared={isShared}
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

      {openCategory && (
        <CategorySheet
          db={db}
          who={who}
          category={openCategory}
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
