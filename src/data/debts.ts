import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  serverTimestamp,
  updateDoc,
  type Firestore,
} from 'firebase/firestore';
import { toIsoDate, type IsoDate } from './dates';
import type { Grosze } from './money';
import type { Person } from './types';

export interface Debt {
  id: string;
  /** Who owes. */
  debtor: Person;
  /** Who is owed; only they can mark the Debt repaid. */
  creditor: Person;
  amount: Grosze;
  note: string;
  date: IsoDate;
  status: 'open' | 'repaid';
  /** The local day it was marked repaid; null while open. */
  repaidOn: IsoDate | null;
  /** Only they can edit (while open) or delete it. */
  createdBy: Person;
  /** Comes from a Split: changes only through its Expense or Receipt. */
  linked: boolean;
  pending: boolean;
}

export interface DebtDraft {
  debtor: Person;
  amount: Grosze;
  note: string;
  date: IsoDate;
}

export const other = (p: Person): Person => (p === 'her' ? 'his' : 'her');

/** Net of open Debts: who owes whom, and how much. Null when nobody owes anything. */
export function debtBalance(debts: readonly Debt[]): { debtor: Person; creditor: Person; amount: Grosze } | null {
  let herOwes = 0;
  for (const d of debts) {
    if (d.status !== 'open') continue;
    herOwes += d.debtor === 'her' ? d.amount : -d.amount;
  }
  if (herOwes === 0) return null;
  return herOwes > 0
    ? { debtor: 'her', creditor: 'his', amount: herOwes }
    : { debtor: 'his', creditor: 'her', amount: -herOwes };
}

/** Newest first. */
export function byDateDesc(a: Debt, b: Debt): number {
  return a.date < b.date ? 1 : a.date > b.date ? -1 : a.id.localeCompare(b.id);
}

/** All Debts, live; both people see every Debt. */
export function subscribeDebts(
  db: Firestore,
  onChange: (debts: Debt[]) => void,
  onError: (err: Error) => void,
): () => void {
  return onSnapshot(
    collection(db, 'debts'),
    { includeMetadataChanges: true },
    (snap) =>
      onChange(
        snap.docs
          .map((d) => {
            // 'estimate' gives a repayment not yet confirmed (offline) a local time.
            const v = d.data({ serverTimestamps: 'estimate' });
            const repaid = v.status === 'repaid';
            const repaidAt: Date | undefined = v.repaidAt?.toDate?.();
            return {
              id: d.id,
              debtor: v.debtor as Person,
              creditor: v.creditor as Person,
              amount: Number(v.amount),
              note: String(v.note ?? ''),
              date: String(v.date),
              status: repaid ? ('repaid' as const) : ('open' as const),
              repaidOn: repaid && repaidAt ? toIsoDate(repaidAt) : null,
              createdBy: v.createdBy as Person,
              linked: typeof v.transactionId === 'string' || typeof v.receiptId === 'string',
              pending: d.metadata.hasPendingWrites,
            };
          })
          .sort(byDateDesc),
      ),
    onError,
  );
}

// Writes resolve only when the server confirms, which never happens offline,
// so callers don't wait for them: the local cache shows the change at once.

export function createDebt(db: Firestore, who: Person, d: DebtDraft): Promise<unknown> {
  return addDoc(collection(db, 'debts'), {
    debtor: d.debtor,
    creditor: other(d.debtor),
    amount: d.amount,
    note: d.note.trim(),
    date: d.date,
    status: 'open',
    createdBy: who,
    repaidAt: null,
    createdAt: serverTimestamp(),
  });
}

export function updateDebt(db: Firestore, id: string, d: DebtDraft): Promise<void> {
  return updateDoc(doc(db, 'debts', id), {
    debtor: d.debtor,
    creditor: other(d.debtor),
    amount: d.amount,
    note: d.note.trim(),
    date: d.date,
  });
}

export function setRepaid(db: Firestore, id: string, repaid: boolean): Promise<void> {
  return updateDoc(
    doc(db, 'debts', id),
    repaid ? { status: 'repaid', repaidAt: serverTimestamp() } : { status: 'open', repaidAt: null },
  );
}

export function deleteDebt(db: Firestore, id: string): Promise<void> {
  return deleteDoc(doc(db, 'debts', id));
}
