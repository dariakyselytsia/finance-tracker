import {
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  where,
  writeBatch,
  type Firestore,
  type QuerySnapshot,
} from 'firebase/firestore';
import type { IsoDate } from './dates';
import type { Grosze } from './money';
import type { LedgerId, Person } from './types';

export interface Deposit {
  id: string;
  owner: Person;
  shared: boolean;
  amount: Grosze;
  store: string;
  date: IsoDate;
  receiptId: string | null;
  status: 'open' | 'returned';
  returnedBy: Person | null;
}

export function depositLedger(d: Pick<Deposit, 'shared' | 'owner'>): LedgerId {
  return d.shared ? 'shared' : d.owner;
}

/** Sum still awaiting return. */
export function openTotal(deposits: readonly Deposit[]): Grosze {
  return deposits.reduce((sum, d) => (d.status === 'open' ? sum + d.amount : sum), 0);
}

/** Newest first. */
export function byDateDesc(a: Deposit, b: Deposit): number {
  return a.date < b.date ? 1 : a.date > b.date ? -1 : a.id.localeCompare(b.id);
}

export function read(snap: QuerySnapshot): Deposit[] {
  return snap.docs.map((d) => {
    const v = d.data();
    return {
      id: d.id,
      owner: v.owner as Person,
      shared: Boolean(v.shared),
      amount: Number(v.amount),
      store: String(v.store ?? ''),
      date: String(v.date),
      receiptId: typeof v.receiptId === 'string' ? v.receiptId : null,
      status: v.status === 'returned' ? 'returned' : 'open',
      returnedBy: v.returnedBy === 'her' || v.returnedBy === 'his' ? v.returnedBy : null,
    };
  });
}

/** Live Deposits the person can see: their own and every shared one. */
export function subscribeDeposits(
  db: Firestore,
  who: Person,
  onChange: (deposits: Deposit[]) => void,
  onError: (err: Error) => void,
): () => void {
  let own: Deposit[] = [];
  let shared: Deposit[] = [];
  const emit = () => {
    const all = new Map([...own, ...shared].map((d) => [d.id, d]));
    onChange([...all.values()].sort(byDateDesc));
  };
  const col = collection(db, 'deposits');
  const a = onSnapshot(query(col, where('owner', '==', who)), (s) => ((own = read(s)), emit()), onError);
  const b = onSnapshot(query(col, where('shared', '==', true)), (s) => ((shared = read(s)), emit()), onError);
  return () => {
    a();
    b();
  };
}

/** Marks Deposits returned (by `who`), or back to awaiting return. */
export function setReturned(db: Firestore, ids: readonly string[], who: Person, returned: boolean): Promise<void> {
  const batch = writeBatch(db);
  for (const id of ids) {
    batch.update(
      doc(db, 'deposits', id),
      returned
        ? { status: 'returned', returnedAt: serverTimestamp(), returnedBy: who }
        : { status: 'open', returnedAt: null, returnedBy: null },
    );
  }
  return batch.commit();
}
