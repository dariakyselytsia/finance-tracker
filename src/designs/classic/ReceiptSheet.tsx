import { useEffect, useState } from 'react';
import type { Firestore } from 'firebase/firestore';
import type { Category } from '../../data/categories';
import { dateLabel } from '../../data/dates';
import { formatMoney } from '../../data/money';
import { deleteReceipt, loadReceipt, renameLines, saveReceipt, type LoadedReceipt } from '../../data/receiptStore';
import { LINE_NAME_MAX, type ReceiptDraft } from '../../data/receipts';
import type { Person } from '../../data/types';
import { useModal } from '../../hooks/useModal';
import app from './App.module.css';
import { PERSON_MARK } from './people';
import { Review } from './ScanSheet';
import { whoseLabel } from './TransactionSheet';
import styles from './Sheet.module.css';
import own from './CategorySheet.module.css';
import { Backdrop } from './Backdrop';

interface Props {
  db: Firestore;
  who: Person;
  receiptId: string;
  categories: Category[];
  onSaved: (date: string) => void;
  onClose: () => void;
  onError: (message: string) => void;
}

type Load = { status: 'loading' } | { status: 'ready'; receipt: LoadedReceipt } | { status: 'error'; message: string };

/** A saved Receipt: its owner edits it, the other person sees its shared part. */
export function ReceiptSheet({ db, who, receiptId, categories, onSaved, onClose, onError }: Props) {
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  useModal(onClose);

  useEffect(() => {
    let live = true;
    loadReceipt(db, who, receiptId).then(
      (receipt) => live && setLoad({ status: 'ready', receipt }),
      (err: unknown) => live && setLoad({ status: 'error', message: err instanceof Error ? err.message : String(err) }),
    );
    return () => {
      live = false;
    };
  }, [db, who, receiptId]);

  const fail = (what: string) => (err: unknown) =>
    onError(`${what}: ${err instanceof Error ? err.message : String(err)}`);

  function save(receipt: LoadedReceipt, draft: ReceiptDraft) {
    saveReceipt(db, who, draft, receipt.saved).catch(fail('Не вдалося зберегти Чек'));
    onSaved(draft.date);
  }

  function remove(receipt: LoadedReceipt) {
    deleteReceipt(db, receipt.saved).catch(fail('Не вдалося видалити Чек'));
    onClose();
  }

  const ledger = load.status === 'ready' && !load.receipt.isOwner ? 'shared' : who;

  return (
    <Backdrop onClose={onClose}>
      <div
        className={`${app.card} ${styles.sheet}`}
        data-ledger={ledger}
        role="dialog"
        aria-modal="true"
        aria-label="Чек"
        onClick={(e) => e.stopPropagation()}
      >
        <div className={styles.form}>
          <div className={styles.head}>
            <div>
              <h2 className={own.title}>Чек</h2>
              {load.status === 'ready' && !load.receipt.isOwner && (
                <p className={own.subtitle}>
                  {PERSON_MARK[load.receipt.owner]} {load.receipt.owner === 'her' ? 'сканувала' : 'сканував'} · видно
                  лише спільні позиції
                </p>
              )}
            </div>
            <button type="button" className={styles.close} aria-label="Закрити" onClick={onClose}>
              ×
            </button>
          </div>

          {load.status === 'loading' && <p className={app.muted}>завантаження…</p>}
          {load.status === 'error' && <p className={styles.problem}>{load.message}</p>}

          {load.status === 'ready' &&
            (load.receipt.isOwner ? (
              <Review
                who={who}
                categories={categories}
                initial={load.receipt.draft}
                onSave={(draft) => save(load.receipt, draft)}
                onDelete={() => remove(load.receipt)}
              />
            ) : (
              <SharedView
                receipt={load.receipt}
                categories={categories}
                onRename={(names) => {
                  renameLines(db, receiptId, names).catch(fail('Не вдалося перейменувати'));
                  onClose();
                }}
              />
            ))}
        </div>
      </div>
    </Backdrop>
  );
}

/** The other person's view: the shared lines, whose names they may change, and nothing else. */
function SharedView({
  receipt,
  categories,
  onRename,
}: {
  receipt: LoadedReceipt;
  categories: Category[];
  onRename: (names: { id: string; nameUk: string }[]) => void;
}) {
  const { draft } = receipt;
  const nameOf = (id: string) => categories.find((c) => c.ledger === 'shared' && c.id === id)?.name ?? 'Без категорії';
  const [names, setNames] = useState<Record<string, string>>(() =>
    Object.fromEntries(draft.lines.map((l) => [l.key, l.nameUk || l.rawName])),
  );
  const changed = draft.lines.flatMap((l) => {
    const name = names[l.key].replace(/\s+/g, ' ').trim();
    return l.id && !l.deposit && name !== (l.nameUk || l.rawName) ? [{ id: l.id, nameUk: name }] : [];
  });
  const valid = changed.every((c) => c.nameUk.length > 0);
  return (
    <>
      <div className={own.summary}>
        <span>
          {draft.store || 'Чек'} · {dateLabel(draft.date)}
        </span>
        <span>усього {formatMoney(draft.total)}</span>
      </div>
      <ul className={own.list}>
        {draft.lines.map((l) => (
          <li key={l.key} className={own.row}>
            <span className={own.main}>
              {l.deposit ? (
                <span>{l.nameUk || l.rawName}</span>
              ) : (
                <input
                  className={`${styles.input} ${own.rename}`}
                  value={names[l.key]}
                  maxLength={LINE_NAME_MAX}
                  aria-label="Назва продукту"
                  aria-invalid={!names[l.key].trim()}
                  onChange={(e) => {
                    const v = e.target.value;
                    setNames((all) => ({ ...all, [l.key]: v }));
                  }}
                />
              )}
              <span className={own.note}>
                {l.deposit ? 'кауція' : nameOf(l.categoryId)}
                {l.split !== 'none' && ` · ${whoseLabel(l.split, receipt.owner)}`}
              </span>
            </span>
            <span className={own.amount}>{formatMoney(l.total)}</span>
          </li>
        ))}
      </ul>
      <p className={own.subtitle}>Назви продуктів можна виправити; решту Чека змінює той, хто його сканував.</p>
      {changed.length > 0 && (
        <div className={styles.actions}>
          <button
            type="button"
            className={`${app.buttonPrimary} ${styles.save}`}
            disabled={!valid}
            onClick={() => onRename(changed)}
          >
            Зберегти назви
          </button>
        </div>
      )}
    </>
  );
}
