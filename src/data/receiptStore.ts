import { collection, doc, serverTimestamp, writeBatch, type Firestore } from 'firebase/firestore';
import { comparablePrice, receiptDeposits, receiptExpenses, type ReceiptDraft } from './receipts';
import type { Person } from './types';

/**
 * Saves a reviewed Receipt with its lines and the Expenses and Deposits made
 * from them, in one batch so they never exist without each other. Each Expense
 * is one "Ledger + Category" pair, its note the Store; each Deposit is one Ledger.
 */
export function saveReceipt(db: Firestore, owner: Person, draft: ReceiptDraft): Promise<void> {
  const batch = writeBatch(db);
  const receipt = doc(collection(db, 'receipts'));
  const store = draft.store.trim();

  batch.set(receipt, {
    owner,
    store,
    date: draft.date,
    total: draft.total,
    hasShared: draft.lines.some((l) => l.ledger === 'shared'),
    createdAt: serverTimestamp(),
  });

  for (const l of draft.lines) {
    const cmp = l.deposit ? null : comparablePrice(l);
    batch.set(doc(collection(receipt, 'lines')), {
      owner,
      shared: l.ledger === 'shared',
      rawName: l.rawName,
      nameUk: l.nameUk.trim(),
      namePl: l.namePl.trim(),
      qty: l.qty,
      qtyUnit: l.qtyUnit,
      packAmount: l.packAmount,
      packUnit: l.packUnit,
      total: l.total,
      deposit: l.deposit,
      categoryId: l.categoryId,
      comparablePrice: cmp?.price ?? null,
      comparableUnit: cmp?.unit ?? null,
    });
  }

  for (const e of receiptExpenses(draft.lines)) {
    batch.set(doc(collection(db, 'transactions')), {
      owner,
      kind: 'expense',
      amount: e.amount,
      date: draft.date,
      categoryId: e.categoryId,
      shared: e.ledger === 'shared',
      note: store,
      receiptId: receipt.id,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  for (const d of receiptDeposits(draft.lines)) {
    batch.set(doc(collection(db, 'deposits')), {
      owner,
      shared: d.ledger === 'shared',
      amount: d.amount,
      store,
      date: draft.date,
      receiptId: receipt.id,
      status: 'open',
      returnedAt: null,
      returnedBy: null,
      createdAt: serverTimestamp(),
    });
  }

  return batch.commit();
}
