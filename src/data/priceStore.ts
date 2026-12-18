import { collection, collectionGroup, getDocs, type Firestore } from 'firebase/firestore';
import { withTheirsToCompare, type PricePoint } from './prices';
import { lineFromDoc } from './receiptStore';
import type { ComparableUnit } from './receipts';
import type { Person } from './types';

const UNITS: readonly string[] = ['kg', 'l', 'pcs'] satisfies ComparableUnit[];

/**
 * Every bought product with a Comparable price `who` can compare: Receipt
 * lines and products on manual Expenses (both are `lines`), their own, the
 * shared ones, and the other person's private ones of the same products.
 */
export async function loadPricePoints(db: Firestore, who: Person): Promise<PricePoint[]> {
  const [lines, allReceipts] = await Promise.all([
    getDocs(collectionGroup(db, 'lines')),
    getDocs(collection(db, 'receipts')),
  ]);

  const receipts = new Map<string, { store: string; date: string; owner: Person }>();
  for (const r of allReceipts.docs) {
    const v = r.data();
    receipts.set(r.id, { store: String(v.store ?? ''), date: String(v.date), owner: v.owner as Person });
  }

  const points = new Map<string, PricePoint>();
  for (const d of lines.docs) {
    const v = d.data();
    if (v.deposit === true || typeof v.comparablePrice !== 'number' || !UNITS.includes(v.comparableUnit)) continue;
    const parent = d.ref.parent.parent;
    // A product on a manual Expense carries its own Store and date.
    const fromExpense = parent?.parent.id === 'transactions';
    const source = fromExpense
      ? { store: String(v.store ?? ''), date: String(v.date ?? ''), owner: v.owner as Person }
      : parent && receipts.get(parent.id);
    if (!source || !source.date) continue;
    const line = lineFromDoc(d.id, v, source.owner);
    const name = line.nameUk.trim() || line.rawName.trim();
    if (!name) continue;
    points.set(d.ref.path, {
      key: d.ref.path,
      name,
      store: source.store,
      date: source.date,
      price: v.comparablePrice,
      unit: v.comparableUnit as ComparableUnit,
      qty: line.qty,
      qtyUnit: line.qtyUnit,
      packAmount: line.packAmount,
      packUnit: line.packUnit,
      total: line.total,
      theirs: source.owner !== who && v.shared !== true,
    });
  }
  return withTheirsToCompare([...points.values()]);
}
