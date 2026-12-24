import { collection, collectionGroup, onSnapshot, type Firestore } from 'firebase/firestore';
import type { SearchLine } from './search';
import type { Person } from './types';

/**
 * Live every product `who` can see, for search: lines of their own and
 * shared Receipts, and products on manual Expenses, theirs or shared. Deposits
 * are left out. (Rules let both people read all lines, for price history; the
 * other person's private ones are dropped here.)
 */
export function subscribeSearchLines(
  db: Firestore,
  who: Person,
  onChange: (lines: SearchLine[]) => void,
  onError: (err: Error) => void,
): () => void {
  let receipts: Map<string, { store: string; date: string; owner: Person }> | null = null;
  let docs: { path: string; parent: string | null; fromExpense: boolean; v: Record<string, unknown> }[] | null = null;

  const emit = () => {
    if (!receipts || !docs) return;
    const lines: SearchLine[] = [];
    for (const { path, parent, fromExpense, v } of docs) {
      if (v.deposit === true || !parent) continue;
      const source = fromExpense
        ? { store: String(v.store ?? ''), date: String(v.date ?? ''), owner: v.owner as Person }
        : receipts.get(parent);
      if (!source || !source.date) continue;
      const shared = v.shared === true;
      if (source.owner !== who && !shared) continue;
      const name = String(v.nameUk ?? '').trim() || String(v.rawName ?? '').trim();
      if (!name) continue;
      lines.push({
        key: path,
        name,
        total: Number(v.total) || 0,
        date: source.date,
        store: source.store,
        owner: source.owner,
        shared,
        categoryId: String(v.categoryId ?? ''),
        receiptId: fromExpense ? null : parent,
        txId: fromExpense ? parent : null,
      });
    }
    onChange(lines);
  };

  const stops = [
    onSnapshot(
      collection(db, 'receipts'),
      (snap) => {
        receipts = new Map(
          snap.docs.map((r) => {
            const v = r.data();
            return [r.id, { store: String(v.store ?? ''), date: String(v.date ?? ''), owner: v.owner as Person }];
          }),
        );
        emit();
      },
      onError,
    ),
    onSnapshot(
      collectionGroup(db, 'lines'),
      (snap) => {
        docs = snap.docs.map((d) => {
          const parent = d.ref.parent.parent;
          return {
            path: d.ref.path,
            parent: parent?.id ?? null,
            fromExpense: parent?.parent.id === 'transactions',
            v: d.data(),
          };
        });
        emit();
      },
      onError,
    ),
  ];
  return () => stops.forEach((stop) => stop());
}
