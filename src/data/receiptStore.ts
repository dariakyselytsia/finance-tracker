import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  where,
  writeBatch,
  type DocumentData,
  type Firestore,
} from 'firebase/firestore';
import {
  comparablePrice,
  type Measure,
  planReceiptSave,
  planSharedRegroup,
  QTY_UNITS,
  PACK_UNITS,
  type PackUnit,
  type QtyUnit,
  type ReceiptDraft,
  type ReceiptLineDraft,
  type SavedReceipt,
} from './receipts';
import { debtRef, readLinkedDebt, syncLinkedDebt } from './linkedDebts';
import { followsSource, linkedDebtId, receiptOwed, SPLITS, type Split } from './split';
import type { Person } from './types';

/**
 * Saves a Receipt, new or edited, with its lines and the Expenses and Deposits
 * made from them, in one batch so they never exist without each other. Each
 * Expense is one "Ledger + Category" pair; each Deposit one Ledger.
 */
export function saveReceipt(
  db: Firestore,
  owner: Person,
  draft: ReceiptDraft,
  saved: SavedReceipt | null = null,
): Promise<void> {
  const batch = writeBatch(db);
  const receipt = saved ? doc(db, 'receipts', saved.id) : doc(collection(db, 'receipts'));
  const store = draft.store.trim();
  const plan = planReceiptSave(draft, saved);
  const fields = {
    store,
    date: draft.date,
    total: draft.total,
    hasShared: draft.lines.some((l) => l.ledger === 'shared'),
  };

  if (saved) batch.update(receipt, fields);
  else batch.set(receipt, { owner, ...fields, createdAt: serverTimestamp() });

  for (const l of draft.lines) {
    const cmp = l.deposit ? null : comparablePrice(l);
    batch.set(l.id ? doc(receipt, 'lines', l.id) : doc(collection(receipt, 'lines')), {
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
      split: l.ledger === 'shared' && !l.deposit ? l.split : 'none',
      categoryId: l.categoryId,
      comparablePrice: cmp?.price ?? null,
      comparableUnit: cmp?.unit ?? null,
    });
  }
  for (const id of plan.lineIdsToDelete) batch.delete(doc(receipt, 'lines', id));

  for (const id of plan.transactionIdsToDelete) batch.delete(doc(db, 'transactions', id));
  for (const e of plan.transactionsToCreate) {
    batch.set(doc(collection(db, 'transactions')), {
      owner,
      kind: 'expense',
      amount: e.amount,
      date: draft.date,
      categoryId: e.categoryId,
      shared: e.ledger === 'shared',
      note: e.note,
      receiptId: receipt.id,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  for (const id of plan.depositIdsToDelete) batch.delete(doc(db, 'deposits', id));
  for (const d of plan.depositsToCreate) {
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

  // One Debt per Receipt for every split shared line together. Left alone when
  // it couldn't be read; a new Receipt has none yet.
  const existingDebt = saved ? saved.debt : null;
  if (existingDebt !== undefined) {
    syncLinkedDebt(batch, debtRef(db, linkedDebtId.receipt(receipt.id)), existingDebt, {
      payer: owner,
      amount: receiptOwed(draft.lines),
      note: store || 'Чек',
      date: draft.date,
      link: { receiptId: receipt.id },
    });
  }

  return batch.commit();
}

/** Deletes a Receipt with every line, Expense and Deposit made from it. */
export function deleteReceipt(db: Firestore, saved: SavedReceipt): Promise<void> {
  const batch = writeBatch(db);
  const receipt = doc(db, 'receipts', saved.id);
  for (const id of saved.lineIds) batch.delete(doc(receipt, 'lines', id));
  for (const t of saved.transactions) batch.delete(doc(db, 'transactions', t.id));
  for (const d of saved.deposits) batch.delete(doc(db, 'deposits', d.id));
  // A repaid or written-off Debt is final and stays.
  if (saved.debt && followsSource(saved.debt)) batch.delete(debtRef(db, linkedDebtId.receipt(saved.id)));
  batch.delete(receipt);
  return batch.commit();
}

export interface LoadedReceipt {
  owner: Person;
  /** False for the other person, who sees only the shared lines and can't edit. */
  isOwner: boolean;
  draft: ReceiptDraft;
  saved: SavedReceipt;
}

export function lineFromDoc(id: string, v: DocumentData, owner: Person): ReceiptLineDraft {
  return {
    key: id,
    id,
    rawName: String(v.rawName ?? ''),
    nameUk: String(v.nameUk ?? ''),
    namePl: String(v.namePl ?? ''),
    qty: Number(v.qty) || 1,
    qtyUnit: (QTY_UNITS as readonly string[]).includes(v.qtyUnit) ? (v.qtyUnit as QtyUnit) : 'pcs',
    packAmount: typeof v.packAmount === 'number' ? v.packAmount : null,
    packUnit: (PACK_UNITS as readonly string[]).includes(v.packUnit) ? (v.packUnit as PackUnit) : null,
    total: Number(v.total) || 0,
    unitPrice: null,
    discount: 0,
    // Lines saved before Deposits existed have no flag.
    deposit: v.deposit === true,
    ledger: v.shared ? 'shared' : owner,
    split: v.shared && (SPLITS as readonly string[]).includes(v.split) ? (v.split as Split) : 'none',
    categoryId: String(v.categoryId ?? ''),
  };
}

/**
 * Loads a Receipt with what `who` may see of it: everything for its owner,
 * only the shared lines, Expenses and Deposits for the other person.
 */
export async function loadReceipt(db: Firestore, who: Person, id: string): Promise<LoadedReceipt> {
  const snap = await getDoc(doc(db, 'receipts', id));
  if (!snap.exists()) throw new Error('Чек не знайдено: можливо, його видалено.');
  const r = snap.data();
  const owner = r.owner as Person;
  const isOwner = owner === who;
  // Queries must match the rules: your own documents, or the shared ones.
  const scope = isOwner ? where('owner', '==', who) : where('shared', '==', true);

  const [lines, txs, deposits, debt] = await Promise.all([
    getDocs(query(collection(db, 'receipts', id, 'lines'), scope)),
    getDocs(query(collection(db, 'transactions'), where('receiptId', '==', id), scope)),
    getDocs(query(collection(db, 'deposits'), where('receiptId', '==', id), scope)),
    readLinkedDebt(debtRef(db, linkedDebtId.receipt(id))),
  ]);

  const store = String(r.store ?? '');
  return {
    owner,
    isOwner,
    draft: {
      store,
      date: String(r.date),
      total: Number(r.total) || 0,
      lines: lines.docs.map((d) => lineFromDoc(d.id, d.data(), owner)),
    },
    saved: {
      id,
      store,
      lineIds: lines.docs.map((d) => d.id),
      transactions: txs.docs.map((d) => {
        const v = d.data();
        return {
          id: d.id,
          ledger: v.shared ? 'shared' : owner,
          categoryId: String(v.categoryId),
          note: String(v.note ?? ''),
        };
      }),
      deposits: deposits.docs.map((d) => {
        const v = d.data();
        return { id: d.id, ledger: v.shared ? 'shared' : owner, amount: Number(v.amount) };
      }),
      debt,
    },
  };
}

/**
 * The Receipt lines an Expense was made from: same Ledger and Category,
 * deposits left out. The other person gets only shared lines, as the rules allow.
 */
export async function loadExpenseLines(
  db: Firestore,
  who: Person,
  tx: { owner: Person; receiptId: string; shared: boolean; categoryId: string },
): Promise<ReceiptLineDraft[]> {
  const scope = tx.owner === who ? where('owner', '==', who) : where('shared', '==', true);
  const snap = await getDocs(query(collection(db, 'receipts', tx.receiptId, 'lines'), scope));
  return snap.docs
    .filter((d) => {
      const v = d.data();
      return Boolean(v.shared) === tx.shared && v.categoryId === tx.categoryId && v.deposit !== true;
    })
    .map((d) => lineFromDoc(d.id, d.data(), tx.owner));
}

/** A change to a shared line of the other person's Receipt. */
export interface SharedLineEdit {
  id: string;
  nameUk: string;
  measure: Measure;
  categoryId: string;
  /** The line's total, unchanged, for its Comparable price. */
  total: number;
}

/**
 * Renames shared lines of the other person's Receipt, fixes their quantity
 * and Pack size and moves them to another shared Category: the only changes
 * they may make to its lines. A Category move regroups the Receipt's Shared
 * expenses in the same batch, so they still add up to its shared lines; the
 * money and any Debt stay as they are. Returns the Receipt as it is after the
 * edits, for the next ones, and the write, which waits for the server.
 */
export function editSharedLines(
  db: Firestore,
  receipt: LoadedReceipt,
  edits: readonly SharedLineEdit[],
): { next: LoadedReceipt; saved: Promise<void> } {
  const batch = writeBatch(db);
  const { id, store } = receipt.saved;
  for (const e of edits) {
    const cmp = comparablePrice({ ...e.measure, total: e.total });
    batch.update(doc(db, 'receipts', id, 'lines', e.id), {
      nameUk: e.nameUk,
      ...e.measure,
      categoryId: e.categoryId,
      comparablePrice: cmp?.price ?? null,
      comparableUnit: cmp?.unit ?? null,
    });
  }

  const before = receipt.draft.lines;
  const after = before.map((l) => {
    const e = edits.find((x) => x.id === l.id);
    return e ? { ...l, nameUk: e.nameUk, ...e.measure, categoryId: e.categoryId } : l;
  });
  const plan = planSharedRegroup(before, after, receipt.saved.transactions);
  const changed = new Map(plan.update.map((u) => [u.id, u.categoryId]));
  const removed = new Set(plan.remove);
  const transactions = receipt.saved.transactions
    .filter((t) => !removed.has(t.id))
    .map((t) => ({ ...t, categoryId: changed.get(t.id) ?? t.categoryId }));
  for (const u of plan.update) {
    batch.update(doc(db, 'transactions', u.id), {
      categoryId: u.categoryId,
      amount: u.amount,
      updatedAt: serverTimestamp(),
    });
  }
  for (const c of plan.create) {
    const ref = doc(collection(db, 'transactions'));
    transactions.push({ id: ref.id, ledger: 'shared', categoryId: c.categoryId, note: store });
    batch.set(ref, {
      owner: receipt.owner,
      kind: 'expense',
      amount: c.amount,
      date: receipt.draft.date,
      categoryId: c.categoryId,
      shared: true,
      note: store,
      receiptId: id,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  for (const t of plan.remove) batch.delete(doc(db, 'transactions', t));
  return {
    next: { ...receipt, draft: { ...receipt.draft, lines: after }, saved: { ...receipt.saved, transactions } },
    saved: batch.commit(),
  };
}
