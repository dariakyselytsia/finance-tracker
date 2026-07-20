import { useEffect, useState, type FormEvent } from 'react';
import { categoriesOf, type Category, type CategoryKind } from '../../data/categories';
import { isIsoDate, today } from '../../data/dates';
import { amountInputValue, parseAmount } from '../../data/money';
import { NOTE_MAX, type Transaction, type TransactionDraft } from '../../data/transactions';
import type { Person } from '../../data/types';
import app from './App.module.css';
import styles from './Sheet.module.css';

interface Props {
  who: Person;
  categories: Category[];
  /** The Transaction being edited, or null for a new one. */
  transaction: Transaction | null;
  onSave: (draft: TransactionDraft) => void;
  onDelete: () => void;
  onClose: () => void;
}

const KIND_LABELS: Record<CategoryKind, string> = { expense: 'Витрата', income: 'Дохід' };

export function TransactionSheet({ who, categories, transaction, onSave, onDelete, onClose }: Props) {
  const [kind, setKind] = useState<CategoryKind>(transaction?.kind ?? 'expense');
  const [amount, setAmount] = useState(transaction ? amountInputValue(transaction.amount) : '');
  const [categoryId, setCategoryId] = useState(transaction?.categoryId ?? '');
  const [date, setDate] = useState(transaction?.date ?? today());
  const [note, setNote] = useState(transaction?.note ?? '');
  const [tried, setTried] = useState(false);

  // Archived Categories can't be picked, but an edited Transaction keeps its own.
  const choices = categoriesOf(categories, who, kind).filter(
    (c) => !c.archived || (transaction && c.id === transaction.categoryId && kind === transaction.kind),
  );

  const parsed = parseAmount(amount);
  const problems = {
    amount: parsed === null ? 'Вкажи суму, наприклад 12,50' : null,
    category: choices.some((c) => c.id === categoryId) ? null : 'Обери Категорію',
    date: isIsoDate(date) ? null : 'Вкажи дату',
  };
  const valid = !problems.amount && !problems.category && !problems.date;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
    };
  }, [onClose]);

  function submit(e: FormEvent) {
    e.preventDefault();
    setTried(true);
    if (!valid || parsed === null) return;
    onSave({ kind, amount: parsed, date, categoryId, note });
  }

  function switchKind(k: CategoryKind) {
    setKind(k);
    if (!categoriesOf(categories, who, k).some((c) => c.id === categoryId)) setCategoryId('');
  }

  return (
    <div className={styles.backdrop} onClick={onClose}>
      <div
        className={`${app.card} ${styles.sheet}`}
        data-ledger={who}
        role="dialog"
        aria-modal="true"
        aria-label={transaction ? 'Редагувати Транзакцію' : 'Нова Транзакція'}
        onClick={(e) => e.stopPropagation()}
      >
        <form onSubmit={submit} className={styles.form} noValidate>
          <div className={styles.head}>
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
            <button type="button" className={styles.close} aria-label="Закрити" onClick={onClose}>
              ×
            </button>
          </div>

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
                aria-invalid={tried && Boolean(problems.amount)}
                onChange={(e) => setAmount(e.target.value)}
              />
              <span className={styles.currency}>zł</span>
            </span>
            {tried && problems.amount && <span className={styles.problem}>{problems.amount}</span>}
          </label>

          <fieldset className={styles.fieldset}>
            <legend className={styles.label}>Категорія</legend>
            <div className={styles.chips} role="radiogroup" aria-label="Категорія">
              {choices.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  role="radio"
                  aria-checked={categoryId === c.id}
                  className={styles.chip}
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
            {transaction && (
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
