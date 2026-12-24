import { collection, collectionGroup, getDocs, query, where, type Firestore } from 'firebase/firestore';
import { byDateDesc as debtOrder, debtFromDoc } from './debts';
import { byDateDesc as depositOrder, read as readDeposits } from './deposits';
import type { ExportData, ExportProduct, ExportReceipt } from './exportData';
import { PACK_UNITS, QTY_UNITS, type ComparableUnit, type PackUnit, type QtyUnit } from './receipts';
import { itemFromDoc, sortItems } from './shopping';
import { SPLITS, type Split } from './split';
import { fromDoc } from './transactionStore';
import type { Person } from './types';

const oneOf = <T extends string>(v: unknown, list: readonly T[]): T | null =>
  (list as readonly unknown[]).includes(v) ? (v as T) : null;

/**
 * Everything `who` can see, from every month: their Transactions and every
 * Shared expense, the products on them, their and shared Receipts, Debts,
 * Deposits and the Shopping list. The other person's private lines, readable
 * for price history, are left out.
 */
export async function loadExportData(db: Firestore, who: Person): Promise<ExportData> {
  const txs = collection(db, 'transactions');
  const deps = collection(db, 'deposits');
  // Straight from the server (the cache when offline): a live query may answer first with only what is cached.
  const [ownTx, sharedTx, debtSnap, ownDep, sharedDep, shopSnap, receiptSnap, lineSnap] = await Promise.all([
    getDocs(query(txs, where('owner', '==', who))),
    getDocs(query(txs, where('shared', '==', true))),
    getDocs(collection(db, 'debts')),
    getDocs(query(deps, where('owner', '==', who))),
    getDocs(query(deps, where('shared', '==', true))),
    getDocs(collection(db, 'shopping')),
    getDocs(collection(db, 'receipts')),
    getDocs(collectionGroup(db, 'lines')),
  ]);
  const byId = <T extends { id: string }>(list: T[]) => [...new Map(list.map((x) => [x.id, x])).values()];
  const transactions = byId([...ownTx.docs, ...sharedTx.docs].map(fromDoc))
    .sort((a, b) => (a.date === b.date ? b.createdMs - a.createdMs : a.date < b.date ? 1 : -1))
    .map(({ createdMs: _, ...t }) => t);
  const debts = debtSnap.docs.map(debtFromDoc).sort(debtOrder);
  const deposits = byId([...readDeposits(ownDep), ...readDeposits(sharedDep)]).sort(depositOrder);
  const shopping = sortItems(shopSnap.docs.map(itemFromDoc));

  const receipts = new Map<string, ExportReceipt & { hasShared: boolean }>();
  for (const r of receiptSnap.docs) {
    const v = r.data();
    receipts.set(r.id, {
      id: r.id,
      owner: v.owner as Person,
      store: String(v.store ?? ''),
      date: String(v.date ?? ''),
      total: Number(v.total) || 0,
      hasShared: v.hasShared === true,
    });
  }
  const txById = new Map(transactions.map((t) => [t.id, t]));

  const products: ExportProduct[] = [];
  for (const d of lineSnap.docs) {
    const v = d.data();
    const parent = d.ref.parent.parent;
    if (!parent) continue;
    const fromExpense = parent.parent.id === 'transactions';
    const shared = v.shared === true;
    const tx = fromExpense ? txById.get(parent.id) : undefined;
    const receipt = fromExpense ? undefined : receipts.get(parent.id);
    const owner = (fromExpense ? v.owner : receipt?.owner) as Person | undefined;
    if (!owner || (owner !== who && !shared)) continue;
    if (fromExpense && !tx) continue;
    const date = fromExpense ? String(v.date ?? tx!.date) : (receipt?.date ?? '');
    if (!date) continue;
    products.push({
      date,
      store: String((fromExpense ? v.store : receipt?.store) ?? ''),
      name: String(v.nameUk ?? '').trim() || String(v.rawName ?? '').trim(),
      rawName: String(v.rawName ?? ''),
      qty: Number(v.qty) || 1,
      qtyUnit: oneOf<QtyUnit>(v.qtyUnit, QTY_UNITS) ?? 'pcs',
      packAmount: typeof v.packAmount === 'number' ? v.packAmount : null,
      packUnit: oneOf<PackUnit>(v.packUnit, PACK_UNITS),
      total: Number(v.total) || 0,
      comparablePrice: typeof v.comparablePrice === 'number' ? v.comparablePrice : null,
      comparableUnit: oneOf<ComparableUnit>(v.comparableUnit, ['kg', 'l', 'pcs']),
      owner,
      ledger: shared ? 'shared' : owner,
      categoryId: tx ? tx.categoryId : String(v.categoryId ?? ''),
      split: shared ? (oneOf<Split>(v.split, SPLITS) ?? 'none') : 'none',
      deposit: v.deposit === true,
      receiptId: fromExpense ? null : parent.id,
      transactionId: fromExpense ? parent.id : null,
    });
  }
  products.sort((a, b) => (a.date === b.date ? a.name.localeCompare(b.name) : a.date < b.date ? 1 : -1));

  return {
    transactions,
    products,
    receipts: [...receipts.values()]
      .filter((r) => r.owner === who || r.hasShared)
      .map(({ hasShared: _, ...r }) => r)
      .sort((a, b) => (a.date < b.date ? 1 : -1)),
    debts,
    deposits,
    shopping,
  };
}
