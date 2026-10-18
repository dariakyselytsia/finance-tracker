import { useEffect, useState, type FormEvent } from 'react';
import type { Firestore } from 'firebase/firestore';
import { categoriesOf, type Category, type CategoryKind } from '../../data/categories';
import { isIsoDate, today } from '../../data/dates';
import { amountInputValue, formatMoney, parseAmount } from '../../data/money';
import { loadPricePoints } from '../../data/priceStore';
import type { PricePoint } from '../../data/prices';
import { parseProducts, productInput, type Product, type ProductInput } from '../../data/products';
import { fromWhose, owedFor, whoseOf, WHOSE, type Whose } from '../../data/split';
import { loadProducts, type ProductsSave } from '../../data/transactionStore';
import { NOTE_MAX, type Transaction, type TransactionDraft } from '../../data/transactions';
import type { LedgerId, Person } from '../../data/types';
import { useModal } from '../../hooks/useModal';
import app from './App.module.css';
import { PERSON_MARK } from './people';
import { ProductsField, ProductsList } from './ProductsField';
import styles from './Sheet.module.css';

interface Props {
  db: Firestore;
  /** The person using the app. */
  who: Person;
  categories: Category[];
  /** The Transaction being edited, or null for a new one. */
  transaction: Transaction | null;
  /** A new Transaction starts as a Shared expense (opened from the shared Ledger). */
  startShared: boolean;
  /** `products` is null when they weren't loaded or can't be changed here: leave them as they are. */
  onSave: (draft: TransactionDraft, products: ProductsSave | null) => void;
  onDelete: () => void;
  onClose: () => void;
  /** For an Expense from a Receipt: open that Receipt. */
  onOpenReceipt?: (receiptId: string) => void;
  /** Puts a product on the Shopping list. */
  onAddToShopping?: (text: string) => void;
}

const KIND_LABELS: Record<CategoryKind, string> = { expense: 'Витрата', income: 'Дохід' };

/** "Whose expense" labels, from the point of view of the person paying. */
export function whoseLabel(w: Whose, payer: Person): string {
  if (w === 'mine') return 'моя';
  if (w === 'shared') return 'спільна';
  if (w === 'half') return '50/50';
  return payer === 'her' ? 'на нього' : 'на неї';
}

/** An Expense's products: loading, loaded, or none to load (a new Expense, one from a Receipt). */
type ProductsLoad = { status: 'loading' } | { status: 'ready'; saved: Product[]; store: string } | { status: 'failed' };

export function TransactionSheet({
  db,
  who,
  categories,
  transaction,
  startShared,
  onSave,
  onDelete,
  onClose,
  onOpenReceipt,
  onAddToShopping,
}: Props) {
  const [addedToShopping, setAddedToShopping] = useState(false);
  // The other person may edit a Shared expense, but not its kind, its sharing or its existence.
  const isOwner = !transaction || transaction.owner === who;
  // An Expense from a Receipt changes through its Receipt; here only the note.
  const fromReceipt = transaction?.receiptId != null;
  const locked = fromReceipt;
  // A split Expense's amount and date drive the other person's Debt: Payer only.
  const amountLocked = locked || (!isOwner && transaction !== null && transaction.split !== 'none');

  const [kind, setKind] = useState<CategoryKind>(transaction?.kind ?? 'expense');
  const [whose, setWhose] = useState<Whose>(
    transaction ? whoseOf(transaction.shared, transaction.split) : startShared ? 'shared' : 'mine',
  );
  const [amount, setAmount] = useState(transaction ? amountInputValue(transaction.amount) : '');
  const [categoryId, setCategoryId] = useState(transaction?.categoryId ?? '');
  const [date, setDate] = useState(transaction?.date ?? today());
  const [note, setNote] = useState(transaction?.note ?? '');
  const [tried, setTried] = useState(false);

  // Products: a manual Expense's own, loaded when it is edited.
  const [load, setLoad] = useState<ProductsLoad>(() =>
    transaction && !fromReceipt ? { status: 'loading' } : { status: 'ready', saved: [], store: '' },
  );
  const [products, setProducts] = useState<ProductInput[]>([]);
  const [store, setStore] = useState('');
  const [known, setKnown] = useState<PricePoint[] | null>(null);
  useEffect(() => {
    if (!transaction || fromReceipt) return;
    let live = true;
    loadProducts(db, who, transaction).then(
      (r) => {
        if (!live) return;
        setLoad({ status: 'ready', saved: r.products, store: r.store });
        setProducts(r.products.map(productInput));
        setStore(r.store);
      },
      () => live && setLoad({ status: 'failed' }),
    );
    return () => {
      live = false;
    };
    // Loaded once, for the Expense the sheet was opened with.
  }, []);
  // Products bought before, for suggestions: only once someone adds one.
  const wantsKnown = products.length > 0 && known === null;
  useEffect(() => {
    if (!wantsKnown) return;
    let live = true;
    loadPricePoints(db, who).then(
      (points) => live && setKnown(points),
      () => live && setKnown([]),
    );
    return () => {
      live = false;
    };
  }, [db, who, wantsKnown]);

  const isShared = whose !== 'mine' && kind === 'expense';
  const split = isShared ? fromWhose(whose).split : 'none';
  const ledger: LedgerId = isShared ? 'shared' : who;

  // Archived Categories can't be picked, but an edited Transaction keeps its own.
  const keepsOwn = (c: Category) =>
    transaction !== null &&
    c.id === transaction.categoryId &&
    kind === transaction.kind &&
    isShared === transaction.shared;
  const choices = categoriesOf(categories, ledger, kind).filter((c) => !c.archived || keepsOwn(c));

  const parsed = parseAmount(amount);
  const editsProducts = isOwner && !locked && kind === 'expense' && load.status === 'ready';
  const checkedProducts = parseProducts(editsProducts ? products : [], parsed);
  const problems = {
    amount: parsed === null ? 'Вкажи суму, наприклад 12,50' : null,
    category: choices.some((c) => c.id === categoryId) ? null : 'Обери Категорію',
    date: isIsoDate(date) ? null : 'Вкажи дату',
    products: checkedProducts.problem,
  };
  const valid = !problems.amount && !problems.category && !problems.date && !problems.products;

  useModal(onClose);

  function submit(e: FormEvent) {
    e.preventDefault();
    setTried(true);
    if (!valid || parsed === null) return;
    // The owner's products are saved as they now are (none for income); otherwise left alone.
    const productsSave: ProductsSave | null =
      isOwner && !locked && load.status === 'ready'
        ? {
            products: kind === 'expense' ? checkedProducts.products : [],
            store: store.trim() || note,
            savedIds: load.saved.flatMap((p) => (p.id ? [p.id] : [])),
          }
        : null;
    onSave({ kind, amount: parsed, date, categoryId, shared: isShared, split, note }, productsSave);
  }

  /** Keeps the picked Category when the new set has the same id (the defaults do). */
  function keepCategoryIfIn(nextLedger: LedgerId, nextKind: CategoryKind) {
    if (!categoriesOf(categories, nextLedger, nextKind).some((c) => c.id === categoryId && !c.archived)) {
      setCategoryId('');
    }
  }

  function switchKind(k: CategoryKind) {
    setKind(k);
    keepCategoryIfIn(whose !== 'mine' && k === 'expense' ? 'shared' : who, k);
  }

  function pickWhose(w: Whose) {
    setWhose(w);
    keepCategoryIfIn(w !== 'mine' ? 'shared' : who, kind);
  }

  const owed = parsed === null ? 0 : owedFor(parsed, split);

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
                {transaction &&
                  transaction.split !== 'none' &&
                  ` · ${whoseLabel(transaction.split, transaction.owner)}`}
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
            <fieldset className={styles.fieldset}>
              <legend className={styles.label}>Чия витрата</legend>
              <div className={`${styles.segmented} ${styles.whose}`} role="radiogroup" aria-label="Чия витрата">
                {WHOSE.map((w) => (
                  <button
                    key={w}
                    type="button"
                    role="radio"
                    aria-checked={whose === w}
                    className={styles.segment}
                    onClick={() => pickWhose(w)}
                  >
                    {whoseLabel(w, who)}
                  </button>
                ))}
              </div>
              <span className={styles.toggleHint}>
                {whose === 'mine'
                  ? 'тільки в моєму Журналі'
                  : whose === 'shared'
                    ? 'видно обом, ніхто нікому не винен'
                    : `${PERSON_MARK[who === 'her' ? 'his' : 'her']} ${who === 'her' ? 'буде винен' : 'буде винна'} ${formatMoney(owed)}`}
              </span>
            </fieldset>
          )}

          {!isOwner && amountLocked && !locked && (
            <p className={styles.locked}>
              Суму й дату поділеної витрати змінює той, хто платив, бо від них залежить Борг.
            </p>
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
                readOnly={amountLocked}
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
                readOnly={amountLocked}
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

          {editsProducts && (
            <ProductsField
              products={products}
              onProducts={setProducts}
              store={store}
              onStore={setStore}
              note={note}
              amount={parsed}
              known={known}
              problem={tried ? problems.products : null}
            />
          )}
          {!editsProducts && load.status === 'ready' && load.saved.length > 0 && (
            <ProductsList products={load.saved} store={load.store} />
          )}
          {isOwner && !locked && kind === 'expense' && load.status === 'loading' && (
            <p className={styles.toggleHint}>завантаження продуктів…</p>
          )}

          {onAddToShopping && kind === 'expense' && note.trim() && (
            <button
              type="button"
              className={styles.shopping}
              disabled={addedToShopping}
              onClick={() => {
                onAddToShopping(note.trim());
                setAddedToShopping(true);
              }}
            >
              {addedToShopping ? `✓ «${note.trim()}» у Списку покупок` : `🛒 «${note.trim()}» у Список покупок`}
            </button>
          )}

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
