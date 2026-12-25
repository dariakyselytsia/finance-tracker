import { useContext, useEffect, useRef, useState, type FormEvent } from 'react';
import type { FirebaseApp } from 'firebase/app';
import type { Firestore } from 'firebase/firestore';
import {
  categoriesOf,
  cleanTag,
  tagSuggestions,
  TAG_MAX,
  type Category,
  type CategoryKind,
} from '../../data/categories';
import {
  CURRENCY_SIGN,
  formatRate,
  impliedRate,
  nbpRate,
  ORIGINAL_MAX,
  toPln,
  type Original,
} from '../../data/currency';
import { dateShort, isIsoDate, today } from '../../data/dates';
import { AMOUNT_MAX, amountInputValue, formatMoney, formatPln, parseAmount, type Grosze } from '../../data/money';
import { loadPricePoints } from '../../data/priceStore';
import type { PricePoint } from '../../data/prices';
import { parseProducts, productInput, type Product, type ProductInput } from '../../data/products';
import type { QuickItem } from '../../data/quickEntry';
import { fromWhose, owedFor, whoseOf, WHOSE, type Whose } from '../../data/split';
import { loadProducts, type ProductsSave } from '../../data/transactionStore';
import { NOTE_MAX, type Transaction, type TransactionDraft } from '../../data/transactions';
import type { LedgerId, Person } from '../../data/types';
import { useModal } from '../../hooks/useModal';
import app from './App.module.css';
import { CurrenciesContext, DisplayContext } from './currencies';
import { PERSON_MARK } from './people';
import { ProductsField, ProductsList } from './ProductsField';
import { QuickEntry } from './QuickEntry';
import styles from './Sheet.module.css';
import { Backdrop } from './Backdrop';

interface Props {
  firebaseApp: FirebaseApp;
  db: Firestore;
  /** The person using the app. */
  who: Person;
  categories: Category[];
  /** The Transaction being edited, or null for a new one. */
  transaction: Transaction | null;
  /** A new Transaction starts as a Shared expense (opened from the shared Ledger). */
  startShared: boolean;
  /** The quick entry's text to start with, when coming back to change it. */
  quickText?: string;
  /** The quick entry held several entries: they are reviewed as a list instead of in this form. */
  onSeveral: (items: QuickItem[], text: string) => void;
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

/** The rate a foreign amount is converted at: NBP's, being fetched, or the one saved with it. */
type RateState =
  | { status: 'none' }
  | { status: 'loading' }
  | { status: 'ready'; rate: number; date: string }
  | { status: 'kept'; rate: number }
  | { status: 'failed' };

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
  firebaseApp,
  db,
  who,
  categories,
  transaction,
  startShared,
  quickText = '',
  onSeveral,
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
  // Amounts can be entered in a currency the person turned on; totals stay in złoty.
  const enabled = useContext(CurrenciesContext);
  const shownIn = useContext(DisplayContext);
  const savedOriginal = transaction?.original ?? null;
  const currencies = ['PLN', ...enabled];
  // A new one starts in the Display currency; a saved one in what it was entered in.
  const [currency, setCurrency] = useState<string>(savedOriginal?.currency ?? (transaction ? 'PLN' : shownIn));
  // One not turned on: saved with the Transaction, or named in the quick entry.
  for (const c of [savedOriginal?.currency, currency]) if (c && !currencies.includes(c)) currencies.push(c);
  const [amount, setAmount] = useState(
    transaction ? amountInputValue(savedOriginal ? savedOriginal.amount : transaction.amount) : '',
  );
  const [rate, setRate] = useState<RateState>(
    savedOriginal ? { status: 'kept', rate: savedOriginal.rate } : { status: 'none' },
  );
  // Złoty typed over the rate (what the bank really took); null follows the rate.
  const [plnText, setPlnText] = useState<string | null>(null);
  const [categoryId, setCategoryId] = useState(transaction?.categoryId ?? '');
  const [date, setDate] = useState(transaction?.date ?? today());
  const [note, setNote] = useState(transaction?.note ?? '');
  const [tag, setTag] = useState(transaction?.tag ?? '');
  const [tried, setTried] = useState(false);

  // NBP's rate for the day, fetched when the currency or date changes; the
  // rate saved with the Transaction stays while neither does.
  useEffect(() => {
    if (currency === 'PLN' || !isIsoDate(date)) return;
    if (savedOriginal && currency === savedOriginal.currency && date === transaction?.date) {
      setRate({ status: 'kept', rate: savedOriginal.rate });
      return;
    }
    let live = true;
    setRate({ status: 'loading' });
    nbpRate(currency, date, today()).then(
      (r) => live && setRate({ status: 'ready', ...r }),
      () => live && setRate({ status: 'failed' }),
    );
    return () => {
      live = false;
    };
    // savedOriginal and transaction are fixed for the sheet's life.
  }, [currency, date]);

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
  // A personal expense in a Deduction Category (taxes) says which one: ZUS, PIT…
  const picked = choices.find((c) => c.id === categoryId);
  const tagged = kind === 'expense' && !isShared && Boolean(picked?.deduction);
  const tagChoices = tagged ? tagSuggestions(picked) : [];

  const foreign = currency !== 'PLN';
  const originalMinor = foreign ? parseAmount(amount, ORIGINAL_MAX) : null;
  const rateValue = rate.status === 'ready' || rate.status === 'kept' ? rate.rate : null;
  const inZloty = (g: Grosze | null) => (g !== null && g > 0 && g <= AMOUNT_MAX ? g : null);
  // Always in złoty: what is saved as the amount and what totals add up.
  const parsed: Grosze | null = !foreign
    ? parseAmount(amount)
    : plnText !== null
      ? parseAmount(plnText)
      : originalMinor !== null && rateValue !== null
        ? inZloty(toPln(originalMinor, rateValue))
        : null;
  const original: Original | null =
    foreign && originalMinor !== null && parsed !== null
      ? {
          currency,
          amount: originalMinor,
          rate: plnText === null && rateValue !== null ? rateValue : impliedRate(parsed, originalMinor),
        }
      : null;
  const editsProducts = isOwner && !locked && kind === 'expense' && load.status === 'ready' && !tagged;
  const checkedProducts = parseProducts(editsProducts ? products : [], parsed);
  const problems = {
    amount:
      foreign && originalMinor !== null && parsed === null
        ? rate.status === 'loading'
          ? 'Чекаю курс НБП…'
          : 'Впиши, скільки це в злотих'
        : parsed === null
          ? 'Вкажи суму, наприклад 12,50'
          : null,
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
    onSave(
      { kind, amount: parsed, original, date, categoryId, shared: isShared, split, note, tag: tagged ? tag : '' },
      productsSave,
    );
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
    beforeQuick.current = null;
    setWhose(w);
    keepCategoryIfIn(w !== 'mine' ? 'shared' : who, kind);
  }

  // Whose and currency as they were before the quick entry filled them, so
  // reading a changed text doesn't inherit them from the last one. Picking
  // either by hand makes what the form has count again.
  const beforeQuick = useRef<{ whose: Whose; currency: string } | null>(null);

  /** Fills the form from the quick entry; what it couldn't tell stays empty to be picked. */
  function fill(items: QuickItem[], text: string) {
    if (items.length > 1) {
      onSeveral(items, text);
      return;
    }
    const x = items[0];
    beforeQuick.current ??= { whose, currency };
    setKind(x.kind);
    if (x.kind === 'expense') setWhose(x.whose);
    setCurrency(x.currency);
    if (x.currency === 'PLN') setRate({ status: 'none' });
    setPlnText(null);
    setAmount(x.amount === null ? '' : amountInputValue(x.amount));
    setCategoryId(x.categoryId);
    setDate(x.date);
    setNote(x.note);
    setTag(x.tag);
    // Shows at once what is still missing.
    setTried(true);
  }

  const owed = parsed === null ? 0 : owedFor(parsed, split);

  const title = transaction ? 'Редагувати Транзакцію' : 'Нова Транзакція';

  return (
    <Backdrop onClose={onClose}>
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

          {!transaction && (
            <QuickEntry
              firebaseApp={firebaseApp}
              categories={categories}
              defaults={{ who, ...(beforeQuick.current ?? { whose, currency }) }}
              startText={quickText}
              onRead={fill}
            />
          )}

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

          <div className={styles.amountField}>
            <span className={styles.label}>Сума</span>
            {currencies.length > 1 && (
              <span className={`${styles.segmented} ${styles.currencies}`} role="radiogroup" aria-label="Валюта">
                {currencies.map((c) => (
                  <button
                    key={c}
                    type="button"
                    role="radio"
                    aria-checked={currency === c}
                    aria-label={c}
                    className={styles.segment}
                    disabled={amountLocked && currency !== c}
                    onClick={() => {
                      beforeQuick.current = null;
                      setCurrency(c);
                      setPlnText(null);
                      if (c === 'PLN') setRate({ status: 'none' });
                    }}
                  >
                    {CURRENCY_SIGN[c] ?? c}
                  </button>
                ))}
              </span>
            )}
            <span className={styles.amountRow}>
              <input
                className={styles.amount}
                value={amount}
                inputMode="decimal"
                autoComplete="off"
                placeholder="0"
                aria-label="Сума"
                data-decor="amount"
                autoFocus={!transaction}
                readOnly={amountLocked}
                aria-invalid={tried && Boolean(problems.amount)}
                onChange={(e) => {
                  setAmount(e.target.value);
                  setPlnText(null);
                }}
              />
              <span className={styles.currency}>{CURRENCY_SIGN[currency] ?? currency}</span>
            </span>
            {foreign && (
              <span className={styles.rateLine}>
                {rate.status === 'loading' && 'курс НБП…'}
                {rate.status === 'failed' &&
                  plnText === null &&
                  'Курсу НБП немає (без інтернету?): впиши суму в злотих.'}
                {plnText === null && parsed !== null && (
                  <>
                    = {formatPln(parsed)}
                    {rate.status === 'ready' && ` · курс НБП ${formatRate(rate.rate)} від ${dateShort(rate.date)}`}
                    {rate.status === 'kept' && ` · курс ${formatRate(rate.rate)}`}
                  </>
                )}
                {!amountLocked && plnText === null && rate.status !== 'loading' && (
                  <button
                    type="button"
                    className={styles.rateEdit}
                    onClick={() => setPlnText(parsed !== null ? amountInputValue(parsed) : '')}
                  >
                    {rate.status === 'failed' ? 'вписати' : 'інша сума в zł'}
                  </button>
                )}
                {plnText !== null && (
                  <span className={styles.plnRow}>
                    =
                    <input
                      className={`${styles.input} ${styles.plnInput}`}
                      value={plnText}
                      inputMode="decimal"
                      aria-label="Сума в злотих"
                      readOnly={amountLocked}
                      onChange={(e) => setPlnText(e.target.value)}
                    />
                    zł
                    {originalMinor !== null && parsed !== null && (
                      <span>· курс {formatRate(impliedRate(parsed, originalMinor))}</span>
                    )}
                    {!amountLocked && (
                      <button type="button" className={styles.rateEdit} onClick={() => setPlnText(null)}>
                        за курсом НБП
                      </button>
                    )}
                  </span>
                )}
              </span>
            )}
            {tried && problems.amount && <span className={styles.problem}>{problems.amount}</span>}
          </div>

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

          {tagged && (
            <fieldset className={styles.fieldset}>
              <legend className={styles.label}>Вид</legend>
              <input
                className={styles.input}
                value={tag}
                maxLength={TAG_MAX}
                placeholder="ZUS, PIT… необов'язково"
                aria-label="Вид"
                readOnly={locked}
                onChange={(e) => setTag(e.target.value)}
              />
              {!locked && (
                <div className={styles.chips} aria-label="Види, що вже були">
                  {tagChoices.map((t) => (
                    <button
                      key={t}
                      type="button"
                      className={styles.chip}
                      aria-pressed={cleanTag(tag).toLocaleLowerCase('uk') === t.toLocaleLowerCase('uk')}
                      onClick={() => setTag(t)}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              )}
            </fieldset>
          )}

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
    </Backdrop>
  );
}
