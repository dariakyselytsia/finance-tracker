import { useCallback, useState } from 'react';
import type { Firestore } from 'firebase/firestore';
import type { Category } from '../../data/categories';
import { addMonths, dayLabel, monthLabel, monthOf, today, type Month } from '../../data/dates';
import { formatMoney } from '../../data/money';
import { expenseBreakdown, groupByDay, totals, type Transaction, type TransactionDraft } from '../../data/transactions';
import { createTransaction, deleteTransaction, updateTransaction } from '../../data/transactionStore';
import type { LedgerId, Person } from '../../data/types';
import { useMonthTransactions } from '../../hooks/useMonthTransactions';
import { TransactionSheet } from './TransactionSheet';
import app from './App.module.css';
import styles from './Ledger.module.css';

interface Props {
  db: Firestore;
  who: Person;
  categories: Category[];
}

type Editing = { tx: Transaction | null } | null;

/** A person's own Ledger, one month at a time. */
export function LedgerScreen({ db, who, categories }: Props) {
  const [month, setMonth] = useState<Month>(() => monthOf(today()));
  const [editing, setEditing] = useState<Editing>(null);
  const [error, setError] = useState<string | null>(null);
  const state = useMonthTransactions(db, who, month);

  const nameOf = (ledger: LedgerId, id: string) =>
    categories.find((c) => c.ledger === ledger && c.id === id)?.name ?? 'Без категорії';
  const categoryName = (t: Transaction) => nameOf(t.shared ? 'shared' : t.owner, t.categoryId);

  const write = (p: Promise<void>) =>
    p.catch((err: unknown) => setError(`Не вдалося зберегти: ${err instanceof Error ? err.message : String(err)}`));

  const close = useCallback(() => setEditing(null), []);

  function save(draft: TransactionDraft) {
    const tx = editing?.tx;
    write(tx ? updateTransaction(db, tx.id, draft) : createTransaction(db, who, draft));
    setEditing(null);
    // Follow the Transaction if it was dated into another month.
    setMonth(monthOf(draft.date));
  }

  const txs = state.status === 'ready' ? state.transactions : [];
  const sum = totals(txs);
  const breakdown = expenseBreakdown(txs);

  return (
    <div className={styles.screen} data-ledger={who}>
      <div className={styles.monthBar}>
        <button type="button" className={styles.arrow} aria-label="Попередній місяць" onClick={() => setMonth(addMonths(month, -1))}>
          ←
        </button>
        <h2 className={styles.month}>{monthLabel(month)}</h2>
        <button type="button" className={styles.arrow} aria-label="Наступний місяць" onClick={() => setMonth(addMonths(month, 1))}>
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
        <section className={app.card} data-ledger={who}>
          <h2 className={app.cardTitle}>Не вдалося завантажити Транзакції</h2>
          <p className={app.cardText}>{state.message}</p>
        </section>
      ) : (
        <div className={styles.grid}>
          <div className={styles.side}>
            <section className={`${app.card} ${styles.totals}`} data-ledger={who} aria-label="Підсумки місяця">
              <Stat label="Витрати" value={formatMoney(sum.expenses)} />
              <Stat label="Доходи" value={formatMoney(sum.income)} />
              <Stat
                label="Різниця"
                value={`${sum.balance < 0 ? '−' : sum.balance > 0 ? '+' : ''}${formatMoney(Math.abs(sum.balance))}`}
                tone={sum.balance < 0 ? 'minus' : 'plus'}
              />
            </section>

            {breakdown.length > 0 && (
              <section className={app.card} data-ledger={who}>
                <h2 className={app.cardTitle}>Витрати за Категоріями</h2>
                <ul className={styles.bars}>
                  {breakdown.map((b) => (
                    <li key={b.categoryId} className={styles.bar}>
                      <span className={styles.barName}>
                        {nameOf(who, b.categoryId)}
                      </span>
                      <span className={styles.barAmount}>
                        {formatMoney(b.amount)} <span className={styles.barShare}>{Math.round(b.share * 100)}%</span>
                      </span>
                      <span className={styles.track} aria-hidden="true">
                        <span className={styles.fill} style={{ width: `${Math.max(b.share * 100, 2)}%` }} />
                      </span>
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
              <section className={app.card} data-ledger={who}>
                <p className={app.cardText}>У цьому місяці ще немає Транзакцій. Натисни «+», щоб додати першу.</p>
              </section>
            ) : (
              groupByDay(txs).map((day) => (
                <section key={day.date} className={`${app.card} ${styles.day}`} data-ledger={who}>
                  <h3 className={styles.dayHead}>
                    <span>{dayLabel(day.date)}</span>
                    <span className={styles.dayBalance}>
                      {day.balance > 0 ? '+' : day.balance < 0 ? '−' : ''}
                      {formatMoney(Math.abs(day.balance))}
                    </span>
                  </h3>
                  <ul className={styles.txList}>
                    {day.transactions.map((t) => (
                      <li key={t.id}>
                        <button type="button" className={styles.tx} onClick={() => setEditing({ tx: t })}>
                          <span className={styles.txMain}>
                            <span className={styles.txCategory}>{categoryName(t)}</span>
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
                      </li>
                    ))}
                  </ul>
                </section>
              ))
            )}
          </div>
        </div>
      )}

      <button type="button" className={styles.fab} aria-label="Додати Транзакцію" onClick={() => setEditing({ tx: null })}>
        +
      </button>

      {editing && (
        <TransactionSheet
          who={who}
          categories={categories}
          transaction={editing.tx}
          onSave={save}
          onDelete={() => {
            if (editing.tx) write(deleteTransaction(db, editing.tx.id));
            setEditing(null);
          }}
          onClose={close}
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
