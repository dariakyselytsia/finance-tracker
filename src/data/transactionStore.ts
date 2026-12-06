import {
  collection,
  deleteDoc,
  doc,
  getDocsFromServer,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  where,
  writeBatch,
  type Firestore,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import type { Category, CategoryKind } from './categories';
import { monthRange, type IsoDate, type Month } from './dates';
import { debtRef, readLinkedDebt, syncLinkedDebt } from './linkedDebts';
import { followsSource, linkedDebtId, owedFor, SPLITS, type Split } from './split';
import type { Transaction, TransactionDraft } from './transactions';
import type { LedgerId, Person } from './types';

function fromDoc(d: QueryDocumentSnapshot): Transaction & { createdMs: number } {
  // 'estimate' gives pending writes (offline) a local time instead of null.
  const v = d.data({ serverTimestamps: 'estimate' });
  return {
    id: d.id,
    owner: v.owner as Person,
    kind: v.kind as CategoryKind,
    amount: Number(v.amount),
    date: String(v.date),
    categoryId: String(v.categoryId),
    shared: Boolean(v.shared),
    split: (SPLITS as readonly string[]).includes(v.split) && v.shared ? (v.split as Split) : 'none',
    note: String(v.note ?? ''),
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

/** Only an expense can be shared, and only a Shared expense can be split. */
function normalize(draft: TransactionDraft) {
  const shared = draft.shared && draft.kind === 'expense';
  return { ...draft, shared, split: shared ? draft.split : 'none', note: draft.note.trim() };
}

/**
 * Saves a Transaction, new or edited, and keeps the Debt its Split creates in
 * step: one batch, so they never disagree. Only the Payer (the owner) touches
 * that Debt; the other person never changes what a split Expense is owed.
 * `warning` is set when the Debt couldn't be checked (offline, not cached);
 * `saved` resolves once the server confirms, which offline is only later.
 */
export async function saveTransaction(
  db: Firestore,
  who: Person,
  existing: Transaction | null,
  draft: TransactionDraft,
  debtNote: string,
): Promise<{ warning: string | null; saved: Promise<void> }> {
  const d = normalize(draft);
  const ref = existing ? doc(db, 'transactions', existing.id) : doc(collection(db, 'transactions'));
  const batch = writeBatch(db);
  if (existing) batch.update(ref, { ...d, updatedAt: serverTimestamp() });
  else batch.set(ref, { owner: who, ...d, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });

  let warning: string | null = null;
  const isPayer = !existing || existing.owner === who;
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

/** Deletes a Transaction and, if it was split, its Debt while that still follows it. */
export async function deleteTransaction(db: Firestore, t: Transaction): Promise<void> {
  if (t.split === 'none') return deleteDoc(doc(db, 'transactions', t.id));
  const batch = writeBatch(db);
  batch.delete(doc(db, 'transactions', t.id));
  const dref = debtRef(db, linkedDebtId.transaction(t.id));
  const debt = await readLinkedDebt(dref);
  if (debt && followsSource(debt)) batch.delete(dref);
  await batch.commit();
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
