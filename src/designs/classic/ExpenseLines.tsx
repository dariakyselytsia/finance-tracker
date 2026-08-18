import { useEffect, useState } from 'react';
import type { Firestore } from 'firebase/firestore';
import { formatMoney } from '../../data/money';
import type { ReceiptLineDraft } from '../../data/receipts';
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

/** An Expense from a Receipt, expanded in the Ledger: its lines, read-only. */
export function ExpenseLines({
  db,
  who,
  tx,
  onOpenReceipt,
  onEditNote,
  onError,
}: {
  db: Firestore;
  who: Person;
  tx: Transaction & { receiptId: string };
  onOpenReceipt: () => void;
  onEditNote: () => void;
  onError: (message: string) => void;
}) {
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [added, setAdded] = useState<ReadonlySet<string>>(new Set());

  useEffect(() => {
    let live = true;
    loadExpenseLines(db, who, tx).then(
      (lines) => live && setLoad({ status: 'ready', lines }),
      (err: unknown) => live && setLoad({ status: 'error', message: err instanceof Error ? err.message : String(err) }),
    );
    return () => {
      live = false;
    };
    // Reload only for a different Expense or a changed amount (the Receipt was edited).
  }, [db, who, tx.id, tx.amount]);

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
                  {l.split !== 'none' ? ` · ${whoseLabel(l.split, tx.owner)}` : ''}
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
        <button type="button" className={styles.link} onClick={onOpenReceipt}>
          Відкрити Чек
        </button>
        <button type="button" className={styles.link} onClick={onEditNote}>
          Опис…
        </button>
      </div>
    </div>
  );
}
