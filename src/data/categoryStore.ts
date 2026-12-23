import {
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  type Firestore,
} from 'firebase/firestore';
import { NAME_MAX, normalizeName, type Category, type CategoryKind } from './categories';
import { SEED } from './seed';
import type { LedgerId, Person } from './types';

const LEDGERS: readonly LedgerId[] = ['her', 'his', 'shared'];

/**
 * Gives `who`'s personal Ledger and the shared Ledger their default Categories,
 * once. The ledgers/{id} marker makes this safe to run on every sign-in and when
 * both people sign in at the same time.
 */
export async function seedLedgers(db: Firestore, who: Person): Promise<void> {
  for (const ledger of [who, 'shared'] as const) {
    await runTransaction(db, async (tx) => {
      const marker = doc(db, 'ledgers', ledger);
      if ((await tx.get(marker)).exists()) return;
      tx.set(marker, { seededAt: serverTimestamp() });
      for (const c of SEED[ledger]) {
        tx.set(doc(db, 'ledgers', ledger, 'categories', c.id), {
          name: c.name,
          kind: c.kind,
          archived: false,
          isOther: c.isOther,
          order: c.order,
        });
      }
    });
  }
}

/** Live Categories of all three Ledgers. */
export function subscribeCategories(
  db: Firestore,
  onChange: (categories: Category[]) => void,
  onError: (err: Error) => void,
): () => void {
  const byLedger = new Map<LedgerId, Category[]>();
  const emit = () => onChange(LEDGERS.flatMap((l) => byLedger.get(l) ?? []));

  const unsubs = LEDGERS.map((ledger) =>
    onSnapshot(
      collection(db, 'ledgers', ledger, 'categories'),
      (snap) => {
        byLedger.set(
          ledger,
          snap.docs.map((d) => {
            const v = d.data();
            return {
              id: d.id,
              ledger,
              name: String(v.name),
              kind: v.kind as CategoryKind,
              archived: Boolean(v.archived),
              isOther: Boolean(v.isOther),
              order: Number(v.order),
              deduction: v.deduction === true,
              tags: Array.isArray(v.tags) ? v.tags.filter((t: unknown): t is string => typeof t === 'string') : [],
            };
          }),
        );
        emit();
      },
      onError,
    ),
  );
  return () => unsubs.forEach((u) => u());
}

function clean(name: string): string {
  return normalizeName(name).slice(0, NAME_MAX);
}

// Writes are fire-and-forget on purpose: with the offline cache, the promise
// resolves only once the server confirms, but the change is visible at once.

/**
 * The id is known at once, so Transactions can be moved into the new Category
 * before the server confirms it (writes reach the server in order).
 */
export function createCategory(
  db: Firestore,
  ledger: LedgerId,
  kind: CategoryKind,
  name: string,
  order: number,
): { id: string; saved: Promise<void> } {
  const ref = doc(collection(db, 'ledgers', ledger, 'categories'));
  const saved = setDoc(ref, { name: clean(name), kind, archived: false, isOther: false, order });
  return { id: ref.id, saved };
}

export function renameCategory(db: Firestore, c: Category, name: string): Promise<void> {
  return updateDoc(doc(db, 'ledgers', c.ledger, 'categories', c.id), { name: clean(name) });
}

/** Marks a personal expense Category as taken from income (taxes), or back. */
export function setCategoryDeduction(db: Firestore, c: Category, deduction: boolean): Promise<void> {
  return updateDoc(doc(db, 'ledgers', c.ledger, 'categories', c.id), { deduction });
}

/** Remembers a Tag used in a Deduction Category, to offer it next time. */
export function rememberTag(db: Firestore, c: Category, tag: string): Promise<void> | null {
  const known = (c.tags ?? []).some((t) => t.toLocaleLowerCase('uk') === tag.toLocaleLowerCase('uk'));
  if (!tag || known || (c.tags ?? []).length >= 50) return null;
  return updateDoc(doc(db, 'ledgers', c.ledger, 'categories', c.id), { tags: arrayUnion(tag) });
}

export function setCategoryArchived(db: Firestore, c: Category, archived: boolean): Promise<void> {
  return updateDoc(doc(db, 'ledgers', c.ledger, 'categories', c.id), { archived });
}

/** Only for Categories without Transactions; the caller checks that. */
export function deleteCategory(db: Firestore, c: Category): Promise<void> {
  return deleteDoc(doc(db, 'ledgers', c.ledger, 'categories', c.id));
}
