import {
  collection,
  deleteField,
  doc,
  getDocs,
  getDocsFromServer,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  where,
  writeBatch,
  type Firestore,
  type DocumentReference,
  type QueryDocumentSnapshot,
  type WriteBatch,
} from 'firebase/firestore';
import type { BankRow, Recorded } from './bank';
import { impliedRate, type Original } from './currency';
import { cleanTag, type Category, type CategoryKind } from './categories';
import { monthRange, type IsoDate, type Month } from './dates';
import { debtRef, readLinkedDebt, syncLinkedDebt } from './linkedDebts';
import type { Product } from './products';
import { comparablePrice, STORE_MAX } from './receipts';
import { lineFromDoc } from './receiptStore';
import { followsSource, linkedDebtId, owedFor, SPLITS, type Split } from './split';
import type { Transaction, TransactionDraft } from './transactions';
import type { LedgerId, Person } from './types';

export function fromDoc(d: QueryDocumentSnapshot): Transaction & { createdMs: number } {
  // 'estimate' gives pending writes (offline) a local time instead of null.
  const v = d.data({ serverTimestamps: 'estimate' });
  return {
    id: d.id,
    owner: v.owner as Person,
    kind: v.kind as CategoryKind,
    amount: Number(v.amount),
    original:
      typeof v.currency === 'string' && typeof v.originalAmount === 'number' && typeof v.rate === 'number'
        ? { currency: v.currency, amount: v.originalAmount, rate: v.rate }
        : null,
    date: String(v.date),
    categoryId: String(v.categoryId),
    shared: Boolean(v.shared),
    split: (SPLITS as readonly string[]).includes(v.split) && v.shared ? (v.split as Split) : 'none',
    note: String(v.note ?? ''),
    tag: typeof v.tag === 'string' ? v.tag : '',
    receiptId: typeof v.receiptId === 'string' ? v.receiptId : null,
    pending: d.metadata.hasPendingWrites,
    createdMs: v.createdAt?.toMillis?.() ?? 0,
  };
}

/** Which Transactions a Ledger shows: its owner's own (Shared expenses included), or every Shared expense. */
const ledgerScope = (ledger: LedgerId) =>
  ledger === 'shared' ? where('shared', '==', true) : where('owner', '==', ledger);

/**
 * Live Transactions of one Ledger dated in [from, to), newest first. A personal
 * Ledger includes its owner's Shared expenses; the shared Ledger holds both people's.
 */
export function subscribeRange(
  db: Firestore,
  ledger: LedgerId,
  from: IsoDate,
  to: IsoDate,
  onChange: (txs: Transaction[]) => void,
  onError: (err: Error) => void,
): () => void {
  const q = query(
    collection(db, 'transactions'),
    ledgerScope(ledger),
    where('date', '>=', from),
    where('date', '<', to),
  );
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap) => {
      const list = snap.docs.map(fromDoc);
      list.sort((a, b) => (a.date === b.date ? b.createdMs - a.createdMs : a.date < b.date ? 1 : -1));
      onChange(list.map(({ createdMs: _, ...t }) => t));
    },
    onError,
  );
}

/** Live Transactions of one Ledger for one month, newest first. */
export function subscribeMonth(
  db: Firestore,
  ledger: LedgerId,
  month: Month,
  onChange: (txs: Transaction[]) => void,
  onError: (err: Error) => void,
): () => void {
  const [from, to] = monthRange(month);
  return subscribeRange(db, ledger, from, to, onChange, onError);
}

/** The date of a Ledger's oldest Transaction, live; null while it has none. */
export function subscribeFirstDate(
  db: Firestore,
  ledger: LedgerId,
  onChange: (date: IsoDate | null) => void,
  onError: (err: Error) => void,
): () => void {
  const q = query(collection(db, 'transactions'), ledgerScope(ledger), orderBy('date'), limit(1));
  return onSnapshot(q, (snap) => onChange(snap.empty ? null : String(snap.docs[0].data().date)), onError);
}

// Writes resolve only when the server confirms, which never happens offline,
// so callers don't wait for them: the local cache shows the change at once.

/** The fields an amount in another currency is stored in, flat. */
function originalFields(o: Original | null) {
  return o ? { currency: o.currency, originalAmount: o.amount, rate: o.rate } : null;
}

/**
 * Only an expense can be shared, and only a Shared expense can be split; only
 * a personal expense has a Tag. An empty Tag isn't stored.
 */
function normalize({ original, tag, ...draft }: TransactionDraft) {
  const shared = draft.shared && draft.kind === 'expense';
  const cleanedTag = draft.kind === 'expense' && !shared ? cleanTag(tag) : '';
  return {
    ...draft,
    shared,
    split: shared ? draft.split : 'none',
    note: draft.note.trim(),
    ...originalFields(original),
    ...(cleanedTag ? { tag: cleanedTag } : null),
  };
}

/** On an edit, a Transaction going back to złoty loses its currency fields. */
const NO_ORIGINAL = { currency: deleteField(), originalAmount: deleteField(), rate: deleteField() };

/** The products to save with an Expense: the list as it should be, and what is saved now. */
export interface ProductsSave {
  products: Product[];
  store: string;
  /** Ids of the products saved before, so removed ones are deleted. */
  savedIds: string[];
}

/**
 * Writes an Expense's products into the batch: each a line under the
 * Transaction, with its Store and date copied for price history.
 */
function writeProducts(
  batch: WriteBatch,
  tx: DocumentReference,
  owner: Person,
  d: { shared: boolean; date: IsoDate },
  save: ProductsSave,
): void {
  const store = save.store.replace(/\s+/g, ' ').trim().slice(0, STORE_MAX);
  const kept = new Set<string>();
  for (const p of save.products) {
    const ref = p.id ? doc(tx, 'lines', p.id) : doc(collection(tx, 'lines'));
    kept.add(ref.id);
    const cmp = comparablePrice(p);
    batch.set(ref, {
      owner,
      shared: d.shared,
      nameUk: p.nameUk,
      qty: p.qty,
      qtyUnit: p.qtyUnit,
      packAmount: p.packAmount,
      packUnit: p.packUnit,
      total: p.total,
      comparablePrice: cmp?.price ?? null,
      comparableUnit: cmp?.unit ?? null,
      store,
      date: d.date,
    });
  }
  for (const id of save.savedIds) if (!kept.has(id)) batch.delete(doc(tx, 'lines', id));
}

/**
 * Saves a Transaction, new or edited, and keeps the Debt its Split creates in
 * step: one batch, so they never disagree. Only the Payer (the owner) touches
 * that Debt; the other person never changes what a split Expense is owed.
 * Products go in the same batch; `products` is null to leave them as they are.
 * `warning` is set when the Debt couldn't be checked (offline, not cached);
 * `saved` resolves once the server confirms, which offline is only later.
 */
export async function saveTransaction(
  db: Firestore,
  who: Person,
  existing: Transaction | null,
  draft: TransactionDraft,
  debtNote: string,
  products: ProductsSave | null = null,
): Promise<{ warning: string | null; saved: Promise<void> }> {
  const d = normalize(draft);
  const ref = existing ? doc(db, 'transactions', existing.id) : doc(collection(db, 'transactions'));
  const batch = writeBatch(db);
  // An edit that drops the Tag deletes it (a no-op when there was none).
  if (existing)
    batch.update(ref, {
      ...(draft.original ? {} : NO_ORIGINAL),
      ...('tag' in d ? {} : { tag: deleteField() }),
      ...d,
      updatedAt: serverTimestamp(),
    });
  else batch.set(ref, { owner: who, ...d, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });

  let warning: string | null = null;
  const isPayer = !existing || existing.owner === who;
  // Income has no products: switching an Expense to income removes them.
  if (isPayer && products && existing?.receiptId == null)
    writeProducts(batch, ref, who, d, d.kind === 'expense' ? products : { ...products, products: [] });

  const touchesDebt = isPayer && (d.split !== 'none' || (existing !== null && existing.split !== 'none'));
  if (touchesDebt) {
    const dref = debtRef(db, linkedDebtId.transaction(ref.id));
    const debt = existing ? await readLinkedDebt(dref) : null;
    if (debt === undefined) warning = 'Борг за цю витрату оновиться, коли буде інтернет: зміни її ще раз онлайн.';
    else
      syncLinkedDebt(batch, dref, debt, {
        payer: who,
        amount: owedFor(d.amount, d.split),
        note: debtNote,
        date: d.date,
        link: { transactionId: ref.id },
      });
  }
  return { warning, saved: batch.commit() };
}

/** Queries must match the rules: the owner reads every product, the other person only shared ones. */
const productsQuery = (db: Firestore, who: Person, t: Pick<Transaction, 'id' | 'owner'>) =>
  query(
    collection(db, 'transactions', t.id, 'lines'),
    t.owner === who ? where('owner', '==', who) : where('shared', '==', true),
  );

/** An Expense's products and the Store they were bought in. */
export async function loadProducts(
  db: Firestore,
  who: Person,
  t: Pick<Transaction, 'id' | 'owner'>,
): Promise<{ products: Product[]; store: string }> {
  const snap = await getDocs(productsQuery(db, who, t));
  const products = snap.docs.map((d): Product => {
    const l = lineFromDoc(d.id, d.data(), t.owner);
    return {
      id: d.id,
      nameUk: l.nameUk,
      qty: l.qty,
      qtyUnit: l.qtyUnit,
      packAmount: l.packAmount,
      packUnit: l.packUnit,
      total: l.total,
    };
  });
  const store = snap.docs.length ? String(snap.docs[0].data().store ?? '') : '';
  return { products: products.sort((a, b) => a.nameUk.localeCompare(b.nameUk, 'uk')), store };
}

/**
 * Deletes a Transaction with its products and, if it was split, its Debt
 * while that still follows it.
 */
export async function deleteTransaction(db: Firestore, t: Transaction): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'transactions', t.id));
  if (!t.receiptId) {
    const products = await getDocs(productsQuery(db, t.owner, t));
    for (const p of products.docs) batch.delete(p.ref);
  }
  if (t.split !== 'none') {
    const dref = debtRef(db, linkedDebtId.transaction(t.id));
    const debt = await readLinkedDebt(dref);
    if (debt && followsSource(debt)) batch.delete(dref);
  }
  await batch.commit();
}

/**
 * Saves payments read from the bank as new Expenses, each with the Debt its
 * Split creates. One batch per 200 payments (a batch holds 500 writes).
 */
export function saveBankRows(
  db: Firestore,
  who: Person,
  rows: readonly BankRow[],
  debtNote: (row: BankRow) => string,
): Promise<void> {
  const commits: Promise<void>[] = [];
  for (let i = 0; i < rows.length; i += 200) {
    const batch = writeBatch(db);
    for (const row of rows.slice(i, i + 200)) {
      const ref = doc(collection(db, 'transactions'));
      const d = normalize({
        kind: row.kind,
        amount: row.amount,
        // The złoty amount may have been corrected in review: keep the rate it implies.
        original: row.original && { ...row.original, rate: impliedRate(row.amount, row.original.amount) },
        date: row.date,
        categoryId: row.categoryId,
        shared: row.ledger === 'shared',
        split: row.split,
        note: row.merchant,
        tag: row.tag,
      });
      batch.set(ref, { owner: who, ...d, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
      syncLinkedDebt(batch, debtRef(db, linkedDebtId.transaction(ref.id)), null, {
        payer: who,
        amount: owedFor(d.amount, d.split),
        note: debtNote(row),
        date: d.date,
        link: { transactionId: ref.id },
      });
    }
    commits.push(batch.commit());
  }
  return Promise.all(commits).then(() => undefined);
}

/**
 * What `who` already recorded in [from, to), to spot a payment recorded
 * before: their Receipts (by the total paid), every Expense of theirs (a
 * Receipt's too, for a file exported from here) and their income.
 */
export async function loadRecorded(db: Firestore, who: Person, from: IsoDate, to: IsoDate): Promise<Recorded[]> {
  const range = [where('owner', '==', who), where('date', '>=', from), where('date', '<', to)];
  const [txs, receipts] = await Promise.all([
    getDocs(query(collection(db, 'transactions'), ...range)),
    getDocs(query(collection(db, 'receipts'), ...range)),
  ]);
  const out: Recorded[] = [];
  for (const r of receipts.docs) {
    const v = r.data();
    out.push({ date: String(v.date), amount: Number(v.total), label: String(v.store || 'Чек') });
  }
  for (const t of txs.docs) {
    const v = t.data();
    const income = v.kind === 'income';
    out.push({
      kind: income ? 'income' : 'expense',
      date: String(v.date),
      amount: Number(v.amount),
      label: String(v.note || (income ? 'Дохід' : v.receiptId ? 'Чек' : 'Витрата')),
    });
  }
  return out;
}

/** Rules allow a person to read their own Transactions and every Shared expense. */
function categoryScope(who: Person, c: Category) {
  return c.ledger === 'shared'
    ? [where('shared', '==', true)]
    : [where('owner', '==', who), where('shared', '==', false)];
}

/** Live Transactions in one Category, from every month, newest first. */
export function subscribeCategoryTransactions(
  db: Firestore,
  who: Person,
  c: Category,
  onChange: (txs: Transaction[]) => void,
  onError: (err: Error) => void,
): () => void {
  const q = query(collection(db, 'transactions'), ...categoryScope(who, c), where('categoryId', '==', c.id));
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap) => {
      const list = snap.docs.map(fromDoc);
      list.sort((a, b) => (a.date === b.date ? b.createdMs - a.createdMs : a.date < b.date ? 1 : -1));
      onChange(list.map(({ createdMs: _, ...t }) => t));
    },
    onError,
  );
}

/**
 * Live every Transaction `who` can see, from all months: their own and every
 * Shared expense, newest first.
 */
export function subscribeVisible(
  db: Firestore,
  who: Person,
  onChange: (txs: Transaction[]) => void,
  onError: (err: Error) => void,
): () => void {
  const parts: [
    Map<string, Transaction & { createdMs: number }> | null,
    Map<string, Transaction & { createdMs: number }> | null,
  ] = [null, null];
  const emit = () => {
    if (!parts[0] || !parts[1]) return;
    const list = [...new Map([...parts[0], ...parts[1]]).values()];
    list.sort((a, b) => (a.date === b.date ? b.createdMs - a.createdMs : a.date < b.date ? 1 : -1));
    onChange(list.map(({ createdMs: _, ...t }) => t));
  };
  const listen = (i: 0 | 1, scope: ReturnType<typeof where>) =>
    onSnapshot(
      query(collection(db, 'transactions'), scope),
      (snap) => {
        parts[i] = new Map(snap.docs.map((d) => [d.id, fromDoc(d)]));
        emit();
      },
      onError,
    );
  const stops = [listen(0, where('owner', '==', who)), listen(1, where('shared', '==', true))];
  return () => stops.forEach((stop) => stop());
}

/** Batches hold at most 500 writes. */
const BATCH_MAX = 500;

/** Moves Transactions into another Category of the same Ledger and kind. */
export async function moveTransactions(db: Firestore, ids: readonly string[], toCategoryId: string): Promise<void> {
  // Commits are not awaited one by one: offline they only resolve once back online.
  const commits: Promise<void>[] = [];
  for (let i = 0; i < ids.length; i += BATCH_MAX) {
    const batch = writeBatch(db);
    for (const id of ids.slice(i, i + BATCH_MAX)) {
      batch.update(doc(db, 'transactions', id), { categoryId: toCategoryId, updatedAt: serverTimestamp() });
    }
    commits.push(batch.commit());
  }
  await Promise.all(commits);
}

/**
 * Whether any Transaction uses the Category, asked of the server so the answer
 * isn't limited to what this device has cached. Throws when offline.
 */
export async function categoryInUse(db: Firestore, who: Person, c: Category): Promise<boolean> {
  const snap = await getDocsFromServer(
    query(collection(db, 'transactions'), ...categoryScope(who, c), where('categoryId', '==', c.id), limit(1)),
  );
  return !snap.empty;
}
