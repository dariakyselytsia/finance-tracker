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
  type QueryDocumentSnapshot,
} from 'firebase/firestore';

export const ITEM_TEXT_MAX = 100;
export const ITEM_QTY_MAX = 20;

export interface ShoppingItem {
  id: string;
  text: string;
  /** Free text such as "2", "1 кг" or "велика"; empty when not given. */
  qty: string;
  done: boolean;
  /** Milliseconds; pending (offline) items get the local time. */
  createdMs: number;
  pending: boolean;
}

/** Still to buy first, newest first (right under where they are added); bought ones after, newest first too. */
export function sortItems(items: readonly ShoppingItem[]): ShoppingItem[] {
  return [...items].sort((a, b) => Number(a.done) - Number(b.done) || b.createdMs - a.createdMs);
}

export const cleanText = (s: string, max: number) => s.replace(/\s+/g, ' ').trim().slice(0, max);

/** The one shared Shopping list, live. */
/** A Shopping list item from its document. */
export function itemFromDoc(d: QueryDocumentSnapshot): ShoppingItem {
  const v = d.data({ serverTimestamps: 'estimate' });
  return {
    id: d.id,
    text: String(v.text ?? ''),
    qty: String(v.qty ?? ''),
    done: Boolean(v.done),
    createdMs: v.createdAt?.toMillis?.() ?? Date.now(),
    pending: d.metadata.hasPendingWrites,
  };
}

export function subscribeShopping(
  db: Firestore,
  onChange: (items: ShoppingItem[]) => void,
  onError: (err: Error) => void,
): () => void {
  return onSnapshot(
    collection(db, 'shopping'),
    { includeMetadataChanges: true },
    (snap) => onChange(sortItems(snap.docs.map(itemFromDoc))),
    onError,
  );
}

// Writes resolve only when the server confirms, which never happens offline,
// so callers don't wait for them: the local cache shows the change at once.

export function addItem(db: Firestore, text: string, qty: string): Promise<unknown> {
  return addDoc(collection(db, 'shopping'), {
    text: cleanText(text, ITEM_TEXT_MAX),
    qty: cleanText(qty, ITEM_QTY_MAX),
    done: false,
    createdAt: serverTimestamp(),
  });
}

export function updateItem(db: Firestore, id: string, change: Partial<Pick<ShoppingItem, 'text' | 'qty' | 'done'>>) {
  const fields: Record<string, unknown> = { ...change };
  if (change.text !== undefined) fields.text = cleanText(change.text, ITEM_TEXT_MAX);
  if (change.qty !== undefined) fields.qty = cleanText(change.qty, ITEM_QTY_MAX);
  return updateDoc(doc(db, 'shopping', id), fields);
}

export function removeItem(db: Firestore, id: string): Promise<void> {
  return deleteDoc(doc(db, 'shopping', id));
}

/** Deletes every bought item at once. */
export function clearBought(db: Firestore, items: readonly ShoppingItem[]): Promise<void> {
  const batch = writeBatch(db);
  for (const i of items) if (i.done) batch.delete(doc(db, 'shopping', i.id));
  return batch.commit();
}
