import { useEffect, useId, useState, type FormEvent } from 'react';
import type { Firestore } from 'firebase/firestore';
import {
  NAME_MAX,
  categoriesOf,
  moveTargets,
  nameProblem,
  nameSuggestions,
  nextOrder,
  type Category,
} from '../../data/categories';
import { createCategory } from '../../data/categoryStore';
import { dateLabel } from '../../data/dates';
import { formatMoney } from '../../data/money';
import type { Transaction } from '../../data/transactions';
import { moveTransactions, subscribeCategoryTransactions } from '../../data/transactionStore';
import type { Person } from '../../data/types';
import { useModal } from '../../hooks/useModal';
import app from './App.module.css';
import { OriginalAmount } from './OriginalAmount';
import { PERSON_MARK } from './people';
import styles from './Sheet.module.css';
import own from './CategorySheet.module.css';
import { Backdrop } from './Backdrop';
import { ExpenseLines } from './ExpenseLines';

interface Props {
  db: Firestore;
  who: Person;
  category: Category;
  categories: Category[];
  /** A personal and a shared Category shown as one bar: the sheet switches between them. */
  pair?: Category[];
  onSwitch?: (c: Category) => void;
  /** An Expense from a Receipt changes Category in its Receipt; this opens it. */
  onOpenReceipt?: (receiptId: string) => void;
  onClose: () => void;
  onError: (message: string) => void;
}

type Load = { status: 'loading' } | { status: 'ready'; txs: Transaction[] } | { status: 'error'; message: string };

/** All Transactions of one Category, across months, to pick some and move them elsewhere. */
export function CategorySheet({
  db,
  who,
  category,
  categories,
  pair = [],
  onSwitch,
  onOpenReceipt,
  onClose,
  onError,
}: Props) {
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [choosing, setChoosing] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  // Expenses from a Receipt opened to their lines, as in the Ledger.
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  useModal(onClose);

  useEffect(
    () =>
      subscribeCategoryTransactions(
        db,
        who,
        category,
        (txs) => {
          setLoad({ status: 'ready', txs });
          // Drop selections of Transactions that have left the Category.
          setSelected((sel) => new Set([...sel].filter((id) => txs.some((t) => t.id === id))));
        },
        (err) => setLoad({ status: 'error', message: err.message }),
      ),
    // Resubscribe only when it's a different Category, not when it's renamed.
    [db, who, category.ledger, category.id],
  );

  const txs = load.status === 'ready' ? load.txs : [];
  const total = txs.reduce((sum, t) => sum + t.amount, 0);
  // Expenses from a Receipt move with their Receipt lines, not here.
  const movable = txs.filter((t) => t.receiptId === null);
  const allSelected = movable.length > 0 && selected.size === movable.length;

  function toggle(id: string) {
    setDone(null);
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelected(next);
  }

  function move(targetId: string, targetName: string) {
    const ids = [...selected];
    moveTransactions(db, ids, targetId).catch((err: unknown) =>
      onError(`Не вдалося перенести: ${err instanceof Error ? err.message : String(err)}`),
    );
    setSelected(new Set());
    setChoosing(false);
    setDone(`Перенесено ${ids.length} у «${targetName}»`);
  }

  const ledgerLabel = category.ledger === 'shared' ? 'спільний Журнал' : 'мій Журнал';
  const kindLabel = category.kind === 'expense' ? 'витрати' : 'доходи';

  return (
    <Backdrop onClose={onClose}>
      <div
        className={`${app.card} ${styles.sheet}`}
        data-ledger={category.ledger}
        role="dialog"
        aria-modal="true"
        aria-label={`Категорія «${category.name}»`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className={styles.form}>
          <div className={styles.head}>
            <div>
              <h2 className={own.title}>{category.name}</h2>
              <p className={own.subtitle}>
                {ledgerLabel} · {kindLabel}
                {category.archived ? ' · в архіві' : ''}
              </p>
            </div>
            <button type="button" className={styles.close} aria-label="Закрити" onClick={onClose}>
              ×
            </button>
          </div>

          {pair.length > 1 && onSwitch && (
            <div className={styles.segmented} role="radiogroup" aria-label="Яка Категорія">
              {pair.map((c) => (
                <button
                  key={c.ledger}
                  type="button"
                  role="radio"
                  aria-checked={c.ledger === category.ledger && c.id === category.id}
                  className={`${styles.segment} ${own.switch}`}
                  onClick={() => onSwitch(c)}
                >
                  {c.ledger === 'shared' ? 'спільна' : 'особиста'}
                </button>
              ))}
            </div>
          )}

          {load.status === 'loading' && <p className={app.muted}>завантаження…</p>}
          {load.status === 'error' && <p className={styles.problem}>{load.message}</p>}
          {done && <p className={own.done}>{done}</p>}

          {load.status === 'ready' && txs.length === 0 && (
            <p className={app.cardText}>У цій Категорії немає Транзакцій.</p>
          )}

          {txs.length > 0 && !choosing && (
            <>
              <div className={own.summary}>
                <span>
                  {txs.length} · {formatMoney(total)}
                </span>
                {movable.length > 0 && (
                  <button
                    type="button"
                    className={own.linkBtn}
                    onClick={() => setSelected(allSelected ? new Set() : new Set(movable.map((t) => t.id)))}
                  >
                    {allSelected ? 'зняти всі' : 'вибрати всі'}
                  </button>
                )}
              </div>

              <ul className={own.list}>
                {txs.map((t) => {
                  const text = (
                    <>
                      <span className={own.main}>
                        <span>
                          {category.ledger === 'shared' && `${PERSON_MARK[t.owner]} `}
                          {dateLabel(t.date)}
                        </span>
                        {(t.note || t.receiptId) && (
                          <span className={own.note}>
                            {t.receiptId ? `з Чека${t.note ? ` · ${t.note}` : ''}` : t.note}
                          </span>
                        )}
                      </span>
                      <span className={own.amount}>
                        {formatMoney(t.amount)}
                        <OriginalAmount original={t.original} className={own.original} />
                      </span>
                    </>
                  );
                  const receiptId = t.receiptId;
                  return (
                    <li key={t.id}>
                      {receiptId === null ? (
                        <label className={own.row}>
                          <input
                            type="checkbox"
                            className={own.check}
                            checked={selected.has(t.id)}
                            onChange={() => toggle(t.id)}
                          />
                          {text}
                        </label>
                      ) : (
                        // Its Category changes in the Receipt, line by line: no checkbox here, but
                        // it opens to its lines and the Receipt, as in the Ledger.
                        <>
                          <button
                            type="button"
                            className={`${own.row} ${own.rowButton}`}
                            aria-expanded={expanded.has(t.id)}
                            onClick={() =>
                              setExpanded((s) => {
                                const next = new Set(s);
                                if (!next.delete(t.id)) next.add(t.id);
                                return next;
                              })
                            }
                          >
                            <span className={own.checkSpace} aria-hidden="true">
                              <svg className={own.chevron} viewBox="0 0 16 16">
                                <path d="M6 3.5 10.5 8 6 12.5" />
                              </svg>
                            </span>
                            {text}
                          </button>
                          {expanded.has(t.id) && (
                            <ExpenseLines
                              db={db}
                              who={who}
                              txs={[{ ...t, receiptId }]}
                              onOpenReceipt={onOpenReceipt && (() => onOpenReceipt(receiptId))}
                              onError={onError}
                            />
                          )}
                        </>
                      )}
                    </li>
                  );
                })}
              </ul>

              {movable.length < txs.length && (
                <p className={own.subtitle}>
                  Витрати з Чека переносять у самому Чеку: розгорни витрату, відкрий Чек і зміни Категорію позицій.
                </p>
              )}

              {movable.length > 0 && (
                <div className={styles.actions}>
                  <button
                    type="button"
                    className={`${app.buttonPrimary} ${styles.save}`}
                    disabled={selected.size === 0}
                    onClick={() => {
                      setDone(null);
                      setChoosing(true);
                    }}
                  >
                    {selected.size ? `Перенести (${selected.size})…` : 'Познач, що перенести'}
                  </button>
                </div>
              )}
            </>
          )}

          {choosing && (
            <MoveTarget
              count={selected.size}
              from={category}
              categories={categories}
              onBack={() => setChoosing(false)}
              onMove={move}
              onCreate={(name) => {
                const siblings = categoriesOf(categories, category.ledger, category.kind);
                const created = createCategory(db, category.ledger, category.kind, name, nextOrder(siblings));
                created.saved.catch((err: unknown) =>
                  onError(`Не вдалося створити Категорію: ${err instanceof Error ? err.message : String(err)}`),
                );
                move(created.id, name.trim());
              }}
            />
          )}
        </div>
      </div>
    </Backdrop>
  );
}

interface TargetProps {
  count: number;
  from: Category;
  categories: Category[];
  onBack: () => void;
  onMove: (id: string, name: string) => void;
  onCreate: (name: string) => void;
}

function MoveTarget({ count, from, categories, onBack, onMove, onCreate }: TargetProps) {
  const [targetId, setTargetId] = useState('');
  const [newName, setNewName] = useState('');
  const listId = useId();
  const targets = moveTargets(categories, from);
  const siblings = categoriesOf(categories, from.ledger, from.kind);
  const problem = newName ? nameProblem(newName, siblings) : null;
  const target = targets.find((c) => c.id === targetId);
  const canMove = newName ? !problem : Boolean(target);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!canMove) return;
    if (newName) onCreate(newName);
    else if (target) onMove(target.id, target.name);
  }

  return (
    <form className={styles.form} onSubmit={submit}>
      <fieldset className={styles.fieldset}>
        <legend className={styles.label}>Куди перенести {count}?</legend>
        <div className={styles.chips} role="radiogroup" aria-label="Категорія">
          {targets.map((c) => (
            <button
              key={c.id}
              type="button"
              role="radio"
              aria-checked={!newName && targetId === c.id}
              className={styles.chip}
              onClick={() => {
                setNewName('');
                setTargetId(c.id);
              }}
            >
              {c.name}
            </button>
          ))}
        </div>
      </fieldset>

      <label className={styles.field}>
        <span className={styles.label}>або в нову Категорію</span>
        <input
          className={styles.input}
          value={newName}
          maxLength={NAME_MAX}
          placeholder="Назва"
          list={listId}
          aria-invalid={Boolean(problem)}
          onChange={(e) => setNewName(e.target.value)}
        />
        <datalist id={listId}>
          {nameSuggestions(categories, from.ledger, from.kind).map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
        {problem && <span className={styles.problem}>{problem}</span>}
      </label>

      <div className={styles.actions}>
        <button type="button" className={app.button} onClick={onBack}>
          Назад
        </button>
        <button type="submit" className={`${app.buttonPrimary} ${styles.save}`} disabled={!canMove}>
          Перенести
        </button>
      </div>
    </form>
  );
}
