import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  serverTimestamp,
  updateDoc,
  writeBatch,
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
  /** Written off: cancelled against the other person's Debts, not paid. */
  status: 'open' | 'repaid' | 'written-off';
  /** Part written off; an open Debt can be partly written off. */
  writtenOff: Grosze;
  /** The local day it was marked repaid; null while open. */
  repaidOn: IsoDate | null;
  /** The local day of the last write-off; null when nothing was written off. */
  writtenOffOn: IsoDate | null;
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

/** What is still owed on a Debt, after any part written off. */
export const owed = (d: Pick<Debt, 'amount' | 'writtenOff'>): Grosze => d.amount - d.writtenOff;

/** Net of open Debts: who owes whom, and how much. Null when nobody owes anything. */
/** What each person still owes on open Debts, before netting. */
export function debtTotals(debts: readonly Debt[]): Record<Person, Grosze> {
  const totals: Record<Person, Grosze> = { her: 0, his: 0 };
  for (const d of debts) if (d.status === 'open') totals[d.debtor] += owed(d);
  return totals;
}

export function debtBalance(debts: readonly Debt[]): { debtor: Person; creditor: Person; amount: Grosze } | null {
  const totals = debtTotals(debts);
  const herOwes = totals.her - totals.his;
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
            const status = repaid || v.status === 'written-off' ? (v.status as Debt['status']) : 'open';
            const repaidAt: Date | undefined = v.repaidAt?.toDate?.();
            const writtenOffAt: Date | undefined = v.writtenOffAt?.toDate?.();
            return {
              id: d.id,
              debtor: v.debtor as Person,
              creditor: v.creditor as Person,
              amount: Number(v.amount),
              note: String(v.note ?? ''),
              date: String(v.date),
              status,
              writtenOff: Number(v.writtenOff ?? 0),
              repaidOn: repaid && repaidAt ? toIsoDate(repaidAt) : null,
              writtenOffOn: writtenOffAt ? toIsoDate(writtenOffAt) : null,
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

export interface WriteOff {
  id: string;
  /** The Debt's new written-off total. */
  writtenOff: Grosze;
  /** Nothing left owed: the Debt is closed as written off. */
  full: boolean;
}

/**
 * Writing off mutual Debts from Splits: as much as both owe each other is
 * cancelled on both sides, oldest Debts first. The smaller side goes entirely;
 * on the larger one the Debt where the amount runs out is written off in part
 * and stays open for the rest. Manual Debts are left alone.
 */
export function planWriteOff(debts: readonly Debt[]): { amount: Grosze; changes: WriteOff[] } {
  const open = debts
    .filter((d) => d.linked && d.status === 'open' && owed(d) > 0)
    .sort((a, b) => (a.date === b.date ? a.id.localeCompare(b.id) : a.date < b.date ? -1 : 1));
  const sides = (['her', 'his'] as const).map((p) => open.filter((d) => d.debtor === p));
  const amount = Math.min(...sides.map((side) => side.reduce((sum, d) => sum + owed(d), 0)));
  const changes: WriteOff[] = [];
  if (amount <= 0) return { amount: 0, changes };
  for (const side of sides) {
    let left = amount;
    for (const d of side) {
      if (left <= 0) break;
      const part = Math.min(owed(d), left);
      left -= part;
      changes.push({ id: d.id, writtenOff: d.writtenOff + part, full: part === owed(d) });
    }
  }
  return { amount, changes };
}

export function writeOffDebts(db: Firestore, changes: readonly WriteOff[]): Promise<void> {
  const batch = writeBatch(db);
  for (const c of changes) {
    batch.update(doc(db, 'debts', c.id), {
      status: c.full ? 'written-off' : 'open',
      writtenOff: c.writtenOff,
      writtenOffAt: serverTimestamp(),
    });
  }
  return batch.commit();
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
