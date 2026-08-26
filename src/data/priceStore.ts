import { collection, collectionGroup, getDocs, query, where, type Firestore } from 'firebase/firestore';
import type { PricePoint } from './prices';
import { lineFromDoc } from './receiptStore';
import type { ComparableUnit } from './receipts';
import type { Person } from './types';

const UNITS: readonly string[] = ['kg', 'l', 'pcs'] satisfies ComparableUnit[];

/**
 * Every Receipt line `who` may see that has a Comparable price: all of their
 * own, and the shared ones of the other person's Receipts. Queries match the
 * rules (own lines, or shared ones), so each is allowed as a whole.
 */
export async function loadPricePoints(db: Firestore, who: Person): Promise<PricePoint[]> {
  const [ownLines, sharedLines, ownReceipts, sharedReceipts] = await Promise.all([
    getDocs(query(collectionGroup(db, 'lines'), where('owner', '==', who))),
    getDocs(query(collectionGroup(db, 'lines'), where('shared', '==', true))),
    getDocs(query(collection(db, 'receipts'), where('owner', '==', who))),
    getDocs(query(collection(db, 'receipts'), where('hasShared', '==', true))),
  ]);

  const receipts = new Map<string, { store: string; date: string; owner: Person }>();
  for (const r of [...ownReceipts.docs, ...sharedReceipts.docs]) {
    const v = r.data();
    receipts.set(r.id, { store: String(v.store ?? ''), date: String(v.date), owner: v.owner as Person });
  }

  const points = new Map<string, PricePoint>();
  for (const d of [...ownLines.docs, ...sharedLines.docs]) {
    const v = d.data();
    const receipt = d.ref.parent.parent && receipts.get(d.ref.parent.parent.id);
    if (!receipt || v.deposit === true || typeof v.comparablePrice !== 'number' || !UNITS.includes(v.comparableUnit))
      continue;
    const line = lineFromDoc(d.id, v, receipt.owner);
    const name = line.nameUk.trim() || line.rawName.trim();
    if (!name) continue;
    points.set(d.ref.path, {
      key: d.ref.path,
      name,
      store: receipt.store,
      date: receipt.date,
      price: v.comparablePrice,
      unit: v.comparableUnit as ComparableUnit,
      qty: line.qty,
      qtyUnit: line.qtyUnit,
      packAmount: line.packAmount,
      packUnit: line.packUnit,
      total: line.total,
    });
  }
  return [...points.values()];
}
