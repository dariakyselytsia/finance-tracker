import { useEffect, useState } from 'react';
import type { Firestore } from 'firebase/firestore';
import { formatMoney } from '../../data/money';
import { groupSameProducts, type ReceiptLineDraft } from '../../data/receipts';
import { loadExpenseLines } from '../../data/receiptStore';
import { addItem } from '../../data/shopping';
import type { Transaction } from '../../data/transactions';
import type { Person } from '../../data/types';
import { whoseLabel } from './TransactionSheet';
import styles from './ExpenseLines.module.css';

type Load =
  { status: 'loading' } | { status: 'ready'; lines: ReceiptLineDraft[] } | { status: 'error'; message: string };

const UNIT = { pcs: 'шт', kg: 'кг', l: 'л', g: 'г', ml: 'мл' } as const;
const num = (n: number) => n.toLocaleString('uk-UA', { maximumFractionDigits: 3 });

/**
 * Expenses from one Receipt, expanded in the Ledger: their lines, read-only,
 * the same product added up. Several Expenses (personal and shared parts of
 * one Category) show as one list, each line marked.
 */
export function ExpenseLines({
  db,
  who,
  txs,
  onOpenReceipt,
  onEditNote,
  onError,
}: {
  db: Firestore;
  who: Person;
  txs: (Transaction & { receiptId: string })[];
  /** Absent where the Receipt can't be opened from. */
  onOpenReceipt?: () => void;
  /** Only when the row is a single Expense, whose note can be edited. */
  onEditNote?: () => void;
  onError: (message: string) => void;
}) {
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [added, setAdded] = useState<ReadonlySet<string>>(new Set());

  // Reload only for different Expenses or changed amounts (the Receipt was edited).
  const key = txs.map((t) => `${t.id}:${t.amount}`).join(',');
  useEffect(() => {
    let live = true;
    Promise.all(txs.map((t) => loadExpenseLines(db, who, t))).then(
      (lists) => live && setLoad({ status: 'ready', lines: groupSameProducts(lists.flat()) }),
      (err: unknown) => live && setLoad({ status: 'error', message: err instanceof Error ? err.message : String(err) }),
    );
    return () => {
      live = false;
    };
  }, [db, who, key]);

  function toShopping(l: ReceiptLineDraft) {
    addItem(db, l.nameUk || l.rawName, '').catch((err: unknown) =>
      onError(`Не вдалося додати в Список покупок: ${err instanceof Error ? err.message : String(err)}`),
    );
    setAdded((s) => new Set(s).add(l.key));
  }

  return (
    <div className={styles.box}>
      {load.status === 'loading' && <p className={styles.muted}>завантаження позицій…</p>}
      {load.status === 'error' && <p className={styles.muted}>{load.message}</p>}
      {load.status === 'ready' && load.lines.length === 0 && <p className={styles.muted}>Позицій не знайдено.</p>}
      {load.status === 'ready' && load.lines.length > 0 && (
        <ul className={styles.list}>
          {load.lines.map((l) => (
            <li key={l.key} className={styles.line}>
              <span className={styles.main}>
                <span>{l.nameUk || l.rawName}</span>
                <span className={styles.meta}>
                  {num(l.qty)} {UNIT[l.qtyUnit]}
                  {l.packAmount && l.packUnit ? ` × ${num(l.packAmount)} ${UNIT[l.packUnit]}` : ''}
                  {l.split !== 'none'
                    ? ` · ${whoseLabel(l.split, txs[0].owner)}`
                    : l.ledger === 'shared'
                      ? ' · спільна'
                      : ''}
                </span>
              </span>
              <span className={styles.amount}>{formatMoney(l.total)}</span>
              <button
                type="button"
                className={styles.cart}
                aria-label={`Додати «${l.nameUk || l.rawName}» у Список покупок`}
                title="У Список покупок"
                disabled={added.has(l.key)}
                onClick={() => toShopping(l)}
              >
                {added.has(l.key) ? '✓' : '🛒'}
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className={styles.actions}>
        {onOpenReceipt && (
          <button type="button" className={styles.link} onClick={onOpenReceipt}>
            Відкрити Чек
          </button>
        )}
        {onEditNote && (
          <button type="button" className={styles.link} onClick={onEditNote}>
            Опис…
          </button>
        )}
      </div>
    </div>
  );
}
