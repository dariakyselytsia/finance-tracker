import {
  collection,
  deleteDoc,
  doc,
  getDocsFromServer,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Firestore,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import type { Category, CategoryKind } from './categories';
import { monthRange, type Month } from './dates';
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
    note: String(v.note ?? ''),
    pending: d.metadata.hasPendingWrites,
    createdMs: v.createdAt?.toMillis?.() ?? 0,
  };
}

/**
 * Live Transactions of one Ledger for one month, newest first. A personal Ledger
 * includes its owner's Shared expenses; the shared Ledger holds both people's.
 */
export function subscribeMonth(
  db: Firestore,
  ledger: LedgerId,
  month: Month,
  onChange: (txs: Transaction[]) => void,
  onError: (err: Error) => void,
): () => void {
  const [from, to] = monthRange(month);
  const q = query(
    collection(db, 'transactions'),
    ledger === 'shared' ? where('shared', '==', true) : where('owner', '==', ledger),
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

// Writes resolve only when the server confirms, which never happens offline,
// so callers don't wait for them: the local cache shows the change at once.

export function createTransaction(db: Firestore, owner: Person, draft: TransactionDraft): Promise<void> {
  return setDoc(doc(collection(db, 'transactions')), {
    owner,
    ...draft,
    shared: draft.shared && draft.kind === 'expense',
    note: draft.note.trim(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

/**
 * Rules compare values, so the other person may send the unchanged `kind` and
 * `shared` along with the fields they are allowed to change.
 */
export function updateTransaction(db: Firestore, id: string, draft: TransactionDraft): Promise<void> {
  return updateDoc(doc(db, 'transactions', id), {
    ...draft,
    shared: draft.shared && draft.kind === 'expense',
    note: draft.note.trim(),
    updatedAt: serverTimestamp(),
  });
}

export function deleteTransaction(db: Firestore, id: string): Promise<void> {
  return deleteDoc(doc(db, 'transactions', id));
}

/**
 * Whether any Transaction uses the Category, asked of the server so the answer
 * isn't limited to what this device has cached. Throws when offline.
 */
export async function categoryInUse(db: Firestore, who: Person, c: Category): Promise<boolean> {
  const scope =
    c.ledger === 'shared'
      ? [where('shared', '==', true)]
      : [where('owner', '==', who), where('shared', '==', false)];
  const snap = await getDocsFromServer(
    query(collection(db, 'transactions'), ...scope, where('categoryId', '==', c.id), limit(1)),
  );
  return !snap.empty;
}
