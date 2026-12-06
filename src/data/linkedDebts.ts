import {
  doc,
  getDoc,
  serverTimestamp,
  type DocumentReference,
  type Firestore,
  type WriteBatch,
} from 'firebase/firestore';
import { other } from './debts';
import type { IsoDate } from './dates';
import type { Grosze } from './money';
import { planDebtSync, type LinkedDebtState } from './split';
import type { Person } from './types';

/** What a linked Debt should say, from its Expense or Receipt. */
export interface LinkedDebtWant {
  payer: Person;
  amount: Grosze;
  note: string;
  date: IsoDate;
  link: { transactionId: string } | { receiptId: string };
}

/**
 * Reads a linked Debt's current state. Undefined when it can't be read (offline
 * and not cached): the caller then leaves the Debt alone rather than guess.
 */
export async function readLinkedDebt(ref: DocumentReference): Promise<LinkedDebtState | null | undefined> {
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;
    const v = snap.data();
    return {
      status: v.status === 'repaid' || v.status === 'written-off' ? v.status : 'open',
      amount: Number(v.amount),
      writtenOff: Number(v.writtenOff ?? 0),
      note: String(v.note ?? ''),
      date: String(v.date),
    };
  } catch {
    return undefined;
  }
}

/** Adds the Debt's create / update / delete to the batch, if any is needed. */
export function syncLinkedDebt(
  batch: WriteBatch,
  ref: DocumentReference,
  existing: LinkedDebtState | null,
  want: LinkedDebtWant,
): void {
  const note = want.note.slice(0, 200);
  switch (planDebtSync(existing, { ...want, note })) {
    case 'create':
      batch.set(ref, {
        debtor: other(want.payer),
        creditor: want.payer,
        amount: want.amount,
        note,
        date: want.date,
        status: 'open',
        createdBy: want.payer,
        repaidAt: null,
        createdAt: serverTimestamp(),
        ...want.link,
      });
      break;
    case 'update':
      batch.update(ref, { amount: want.amount, note, date: want.date });
      break;
    case 'delete':
      batch.delete(ref);
      break;
  }
}

export const debtRef = (db: Firestore, id: string) => doc(db, 'debts', id);
