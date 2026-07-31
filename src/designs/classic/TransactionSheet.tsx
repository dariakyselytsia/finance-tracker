import { useState, type FormEvent } from 'react';
import { categoriesOf, type Category, type CategoryKind } from '../../data/categories';
import { isIsoDate, today } from '../../data/dates';
import { amountInputValue, parseAmount } from '../../data/money';
import { NOTE_MAX, type Transaction, type TransactionDraft } from '../../data/transactions';
import type { LedgerId, Person } from '../../data/types';
import { useModal } from '../../hooks/useModal';
import app from './App.module.css';
import { PERSON_MARK } from './people';
import styles from './Sheet.module.css';

interface Props {
  /** The person using the app. */
  who: Person;
  categories: Category[];
  /** The Transaction being edited, or null for a new one. */
  transaction: Transaction | null;
  /** A new Transaction starts as a Shared expense (opened from the shared Ledger). */
  startShared: boolean;
  onSave: (draft: TransactionDraft) => void;
  onDelete: () => void;
  onClose: () => void;
  /** For an Expense from a Receipt: open that Receipt. */
  onOpenReceipt?: (receiptId: string) => void;
}

const KIND_LABELS: Record<CategoryKind, string> = { expense: 'Витрата', income: 'Дохід' };

export function TransactionSheet({
  who,
  categories,
  transaction,
  startShared,
  onSave,
  onDelete,
  onClose,
  onOpenReceipt,
}: Props) {
  // The other person may edit a Shared expense, but not its kind, its sharing or its existence.
  const isOwner = !transaction || transaction.owner === who;
  // An Expense from a Receipt changes through its Receipt; here only the note.
  const fromReceipt = transaction?.receiptId != null;
  const locked = fromReceipt;

  const [kind, setKind] = useState<CategoryKind>(transaction?.kind ?? 'expense');
  const [shared, setShared] = useState(transaction?.shared ?? startShared);
  const [amount, setAmount] = useState(transaction ? amountInputValue(transaction.amount) : '');
  const [categoryId, setCategoryId] = useState(transaction?.categoryId ?? '');
  const [date, setDate] = useState(transaction?.date ?? today());
  const [note, setNote] = useState(transaction?.note ?? '');
  const [tried, setTried] = useState(false);

  const isShared = shared && kind === 'expense';
  const ledger: LedgerId = isShared ? 'shared' : who;

  // Archived Categories can't be picked, but an edited Transaction keeps its own.
  const keepsOwn = (c: Category) =>
    transaction !== null &&
    c.id === transaction.categoryId &&
    kind === transaction.kind &&
    isShared === transaction.shared;
  const choices = categoriesOf(categories, ledger, kind).filter((c) => !c.archived || keepsOwn(c));

  const parsed = parseAmount(amount);
  const problems = {
    amount: parsed === null ? 'Вкажи суму, наприклад 12,50' : null,
    category: choices.some((c) => c.id === categoryId) ? null : 'Обери Категорію',
    date: isIsoDate(date) ? null : 'Вкажи дату',
  };
  const valid = !problems.amount && !problems.category && !problems.date;

  useModal(onClose);

  function submit(e: FormEvent) {
    e.preventDefault();
    setTried(true);
    if (!valid || parsed === null) return;
    onSave({ kind, amount: parsed, date, categoryId, shared: isShared, note });
  }

  /** Keeps the picked Category when the new set has the same id (the defaults do). */
  function keepCategoryIfIn(nextLedger: LedgerId, nextKind: CategoryKind) {
    if (!categoriesOf(categories, nextLedger, nextKind).some((c) => c.id === categoryId && !c.archived)) {
      setCategoryId('');
    }
  }

  function switchKind(k: CategoryKind) {
    setKind(k);
    keepCategoryIfIn(shared && k === 'expense' ? 'shared' : who, k);
  }

  function toggleShared() {
    setShared(!shared);
    keepCategoryIfIn(!shared ? 'shared' : who, kind);
  }

  const title = transaction ? 'Редагувати Транзакцію' : 'Нова Транзакція';

  return (
    <div className={styles.backdrop} onClick={onClose}>
      <div
        className={`${app.card} ${styles.sheet}`}
        data-ledger={ledger}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
      >
        <form onSubmit={submit} className={styles.form} noValidate>
          <div className={styles.head}>
            {isOwner && !locked ? (
              <div className={styles.segmented} role="radiogroup" aria-label="Тип">
                {(['expense', 'income'] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    role="radio"
                    aria-checked={kind === k}
                    className={styles.segment}
                    onClick={() => switchKind(k)}
                  >
                    {KIND_LABELS[k]}
                  </button>
                ))}
              </div>
            ) : (
              <p className={styles.payer}>
                {fromReceipt ? 'Витрата з Чека' : 'Спільна витрата'}
                {transaction?.shared && (
                  <>
                    {' · '}
                    {PERSON_MARK[transaction.owner]} {transaction.owner === 'her' ? 'платила' : 'платив'}
                  </>
                )}
              </p>
            )}
            <button type="button" className={styles.close} aria-label="Закрити" onClick={onClose}>
              ×
            </button>
          </div>

          {locked && (
            <div className={styles.locked}>
              <p>Суму, Категорію й дату цієї витрати змінюють у самому Чеку. Тут можна змінити лише опис.</p>
              {onOpenReceipt && transaction?.receiptId && (
                <button
                  type="button"
                  className={app.button}
                  onClick={() => transaction.receiptId && onOpenReceipt(transaction.receiptId)}
                >
                  Відкрити Чек
                </button>
              )}
            </div>
          )}

          {isOwner && !locked && kind === 'expense' && (
            <button
              type="button"
              className={styles.toggle}
              role="switch"
              aria-checked={isShared}
              onClick={toggleShared}
            >
              <span className={styles.toggleTrack} aria-hidden="true">
                <span className={styles.toggleThumb} />
              </span>
              <span>
                Спільна витрата
                <span className={styles.toggleHint}>
                  {isShared ? 'видно обом, Категорії зі спільного Журналу' : 'тільки в моєму Журналі'}
                </span>
              </span>
            </button>
          )}

          <label className={styles.amountField}>
            <span className={styles.label}>Сума</span>
            <span className={styles.amountRow}>
              <input
                className={styles.amount}
                value={amount}
                inputMode="decimal"
                autoComplete="off"
                placeholder="0"
                autoFocus={!transaction}
                readOnly={locked}
                aria-invalid={tried && Boolean(problems.amount)}
                onChange={(e) => setAmount(e.target.value)}
              />
              <span className={styles.currency}>zł</span>
            </span>
            {tried && problems.amount && <span className={styles.problem}>{problems.amount}</span>}
          </label>

          <fieldset className={styles.fieldset}>
            <legend className={styles.label}>Категорія{isShared ? ' (спільна)' : ''}</legend>
            <div className={styles.chips} role="radiogroup" aria-label="Категорія">
              {choices.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  role="radio"
                  aria-checked={categoryId === c.id}
                  className={styles.chip}
                  disabled={locked && categoryId !== c.id}
                  onClick={() => setCategoryId(c.id)}
                >
                  {c.name}
                </button>
              ))}
            </div>
            {tried && problems.category && <span className={styles.problem}>{problems.category}</span>}
          </fieldset>

          <div className={styles.row}>
            <label className={styles.field}>
              <span className={styles.label}>Дата</span>
              <input
                type="date"
                className={styles.input}
                value={date}
                readOnly={locked}
                aria-invalid={tried && Boolean(problems.date)}
                onChange={(e) => setDate(e.target.value)}
              />
            </label>
            <label className={`${styles.field} ${styles.grow}`}>
              <span className={styles.label}>Опис</span>
              <input
                className={styles.input}
                value={note}
                maxLength={NOTE_MAX}
                placeholder="необов'язково"
                onChange={(e) => setNote(e.target.value)}
              />
            </label>
          </div>

          <div className={styles.actions}>
            {transaction && isOwner && !locked && (
              <button
                type="button"
                className={`${app.button} ${styles.delete}`}
                onClick={() => confirm('Видалити цю Транзакцію?') && onDelete()}
              >
                Видалити
              </button>
            )}
            <button type="submit" className={`${app.buttonPrimary} ${styles.save}`}>
              {transaction ? 'Зберегти' : 'Додати'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
