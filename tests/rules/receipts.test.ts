import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import {
  collection,
  collectionGroup,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';
import { HER, HIS, STRANGER, as, resetRulesEnv, seed, setupRulesEnv, teardownRulesEnv } from './env';

const category = { name: 'X', kind: 'expense', archived: false, isOther: false, order: 1 };
const created = Timestamp.fromDate(new Date('2026-12-01T10:00:00Z'));

const receipt = (over: Record<string, unknown> = {}) => ({
  owner: 'her',
  store: 'Biedronka',
  date: '2026-12-06',
  total: 2000,
  hasShared: true,
  createdAt: serverTimestamp(),
  ...over,
});

const line = (over: Record<string, unknown> = {}) => ({
  owner: 'her',
  shared: false,
  rawName: 'MLEKO 1L',
  nameUk: 'молоко',
  namePl: 'mleko',
  qty: 1,
  qtyUnit: 'pcs',
  packAmount: 1,
  packUnit: 'l',
  total: 1000,
  categoryId: 'groceries',
  comparablePrice: 1000,
  comparableUnit: 'l',
  ...over,
});

const expense = (over: Record<string, unknown> = {}) => ({
  owner: 'her',
  kind: 'expense',
  amount: 1000,
  date: '2026-12-06',
  categoryId: 'groceries',
  shared: false,
  note: 'Biedronka',
  receiptId: 'r1',
  createdAt: serverTimestamp(),
  updatedAt: serverTimestamp(),
  ...over,
});

/** Saves a Receipt the way the app does: Receipt, lines and Expenses in one batch. */
function saveReceipt(
  db: Firestore,
  id: string,
  over: { receipt?: Record<string, unknown>; txReceiptId?: string } = {},
) {
  const batch = writeBatch(db);
  batch.set(doc(db, `receipts/${id}`), receipt(over.receipt));
  batch.set(doc(db, `receipts/${id}/lines/l1`), line());
  batch.set(doc(db, `receipts/${id}/lines/l2`), line({ shared: true }));
  batch.set(doc(db, `transactions/${id}-a`), expense({ receiptId: over.txReceiptId ?? id }));
  batch.set(doc(db, `transactions/${id}-b`), expense({ receiptId: over.txReceiptId ?? id, shared: true }));
  return batch.commit();
}

beforeAll(setupRulesEnv);
afterAll(teardownRulesEnv);
beforeEach(async () => {
  await resetRulesEnv();
  await seed({
    [`members/${HER}`]: { who: 'her' },
    [`members/${HIS}`]: { who: 'his' },
    'ledgers/her/categories/groceries': category,
    'ledgers/his/categories/groceries': category,
    'ledgers/shared/categories/groceries': category,
    'ledgers/shared/categories/care': { ...category, name: 'Догляд' },
    'ledgers/shared/categories/old': { ...category, name: 'Старе', archived: true },
    // A saved Receipt of hers with one personal and one shared line and Expense.
    'receipts/saved': { ...receipt(), createdAt: created },
    'receipts/saved/lines/personal': line(),
    'receipts/saved/lines/shared': line({ shared: true }),
    'receipts/private': { ...receipt({ hasShared: false }), createdAt: created },
    'transactions/saved-personal': { ...expense({ receiptId: 'saved' }), createdAt: created, updatedAt: created },
    'transactions/saved-shared': {
      ...expense({ receiptId: 'saved', shared: true }),
      createdAt: created,
      updatedAt: created,
    },
  });
});

describe('saving a Receipt', () => {
  it('writes the Receipt, its lines and its Expenses in one batch', async () => {
    await assertSucceeds(saveReceipt(as(HER), 'r1'));
  });

  it("can't attach Expenses to someone else's or a missing Receipt", async () => {
    await assertFails(saveReceipt(as(HER), 'r2', { txReceiptId: 'nope' }));
    await assertFails(saveReceipt(as(HIS), 'r3', { receipt: { owner: 'her' } }));
  });

  it('rejects a Receipt with bad fields', async () => {
    await assertFails(saveReceipt(as(HER), 'r4', { receipt: { total: 12.5 } }));
    await assertFails(saveReceipt(as(HER), 'r5', { receipt: { photo: 'x' } }));
  });

  it('is denied to strangers', async () => {
    await assertFails(saveReceipt(as(STRANGER), 'r6'));
  });

  it('allows shared lines only on a Receipt marked as having them', async () => {
    await assertFails(saveReceipt(as(HER), 'r7', { receipt: { hasShared: false } }));
  });
});

describe('seeing a Receipt', () => {
  it('shows the other person a Receipt with Shared expenses, and only its shared lines', async () => {
    await assertSucceeds(getDoc(doc(as(HIS), 'receipts/saved')));
    await assertSucceeds(getDoc(doc(as(HIS), 'receipts/saved/lines/shared')));
    await assertFails(getDoc(doc(as(HIS), 'receipts/saved/lines/personal')));
    await assertSucceeds(getDocs(query(collection(as(HIS), 'receipts/saved/lines'), where('shared', '==', true))));
    await assertFails(getDocs(collection(as(HIS), 'receipts/saved/lines')));
  });

  it('hides a Receipt without Shared expenses', async () => {
    await assertFails(getDoc(doc(as(HIS), 'receipts/private')));
  });
});

describe('Expenses from a Receipt', () => {
  const bump = { updatedAt: serverTimestamp() };

  it('take only note edits directly, from the owner or, if shared, the other person', async () => {
    await assertSucceeds(updateDoc(doc(as(HER), 'transactions/saved-personal'), { note: 'молоко', ...bump }));
    await assertSucceeds(updateDoc(doc(as(HIS), 'transactions/saved-shared'), { note: 'ок', ...bump }));
  });

  it("can't change a personal one's amount or Category directly, even for the owner", async () => {
    await assertFails(updateDoc(doc(as(HER), 'transactions/saved-personal'), { amount: 1, ...bump }));
    await assertFails(updateDoc(doc(as(HER), 'transactions/saved-personal'), { categoryId: 'care', ...bump }));
  });

  it('let the other person regroup Shared ones when moving shared lines between Categories', async () => {
    const shared = doc(as(HIS), 'transactions/saved-shared');
    await assertSucceeds(updateDoc(shared, { amount: 400, categoryId: 'care', ...bump }));
    await assertFails(updateDoc(shared, { categoryId: 'old', ...bump }));
    await assertFails(updateDoc(shared, { shared: false, ...bump }));
    await assertFails(updateDoc(shared, { owner: 'his', ...bump }));

    // A new Shared expense goes in the name of whoever scanned the Receipt.
    await assertSucceeds(setDoc(doc(as(HIS), 'transactions/new'), expense({ receiptId: 'saved', shared: true })));
    await assertFails(setDoc(doc(as(HIS), 'transactions/new2'), expense({ receiptId: 'saved' })));
    await assertFails(
      setDoc(doc(as(HIS), 'transactions/new3'), expense({ receiptId: 'saved', shared: true, owner: 'his' })),
    );
    await assertFails(setDoc(doc(as(HIS), 'transactions/new4'), expense({ receiptId: 'private', shared: true })));
    await assertFails(setDoc(doc(as(HIS), 'transactions/new5'), expense({ receiptId: 'nope', shared: true })));

    await assertSucceeds(deleteDoc(doc(as(HIS), 'transactions/saved-shared')));
    await assertFails(deleteDoc(doc(as(HIS), 'transactions/saved-personal')));
  });

  it("don't let the other person remove a Shared expense made by hand", async () => {
    const { receiptId: _, ...byHand } = expense({ shared: true });
    await assertSucceeds(setDoc(doc(as(HER), 'transactions/manual'), byHand));
    await assertFails(deleteDoc(doc(as(HIS), 'transactions/manual')));
  });

  it("can't gain or lose a receiptId", async () => {
    await assertFails(updateDoc(doc(as(HER), 'transactions/saved-personal'), { receiptId: 'private', ...bump }));
  });
});

describe('editing a saved Receipt', () => {
  it('lets the owner rewrite it: Receipt, lines and re-created Expenses in one batch', async () => {
    const db = as(HER);
    const batch = writeBatch(db);
    batch.update(doc(db, 'receipts/saved'), { store: 'Biedronka', total: 1500, hasShared: false });
    batch.set(doc(db, 'receipts/saved/lines/personal'), line({ total: 1500 }));
    batch.delete(doc(db, 'receipts/saved/lines/shared'));
    batch.delete(doc(db, 'transactions/saved-personal'));
    batch.delete(doc(db, 'transactions/saved-shared'));
    batch.set(doc(db, 'transactions/saved-new'), expense({ receiptId: 'saved', amount: 1500 }));
    await assertSucceeds(batch.commit());
  });

  it("doesn't let the other person change it", async () => {
    const db = as(HIS);
    await assertFails(updateDoc(doc(db, 'receipts/saved'), { total: 1 }));
    const batch = writeBatch(db);
    batch.delete(doc(db, 'receipts/saved/lines/shared'));
    await assertFails(batch.commit());
  });

  it('lets the owner delete it with everything made from it', async () => {
    const db = as(HER);
    const batch = writeBatch(db);
    batch.delete(doc(db, 'receipts/saved/lines/personal'));
    batch.delete(doc(db, 'receipts/saved/lines/shared'));
    batch.delete(doc(db, 'transactions/saved-personal'));
    batch.delete(doc(db, 'transactions/saved-shared'));
    batch.delete(doc(db, 'receipts/saved'));
    await assertSucceeds(batch.commit());
  });

  it('allows the queries the app loads a Receipt with', async () => {
    const mine = where('owner', '==', 'her');
    const shared = where('shared', '==', true);
    const byReceipt = where('receiptId', '==', 'saved');
    await assertSucceeds(getDocs(query(collection(as(HER), 'receipts/saved/lines'), mine)));
    await assertSucceeds(getDocs(query(collection(as(HER), 'transactions'), byReceipt, mine)));
    await assertSucceeds(getDocs(query(collection(as(HIS), 'transactions'), byReceipt, shared)));
    await assertFails(getDocs(query(collection(as(HIS), 'transactions'), byReceipt, mine)));
  });
});

describe('price history', () => {
  it('reads lines across Receipts: your own, or shared ones, never all of them', async () => {
    const lines = (db: Firestore) => collectionGroup(db, 'lines');
    await assertSucceeds(getDocs(query(lines(as(HER)), where('owner', '==', 'her'))));
    await assertSucceeds(getDocs(query(lines(as(HIS)), where('shared', '==', true))));
    await assertFails(getDocs(query(lines(as(HIS)), where('owner', '==', 'her'))));
    await assertFails(getDocs(lines(as(HIS))));
    await assertFails(getDocs(query(lines(as(STRANGER)), where('shared', '==', true))));
  });
});

describe('renaming products', () => {
  it("lets the other person rename a shared line of the owner's Receipt, and nothing else", async () => {
    const theirs = doc(as(HIS), 'receipts/saved/lines/shared');
    await assertSucceeds(updateDoc(theirs, { nameUk: 'молоко 3,2%' }));
    await assertFails(updateDoc(theirs, { nameUk: '' }));
    await assertFails(updateDoc(theirs, { nameUk: 'сир', total: 1 }));
    await assertFails(updateDoc(theirs, { owner: 'his' }));
    await assertFails(updateDoc(theirs, { shared: false }));
    await assertFails(updateDoc(theirs, { owner: 'his', categoryId: 'care' }));
    await assertFails(updateDoc(doc(as(HIS), 'receipts/saved/lines/personal'), { nameUk: 'сир' }));
    await assertFails(updateDoc(doc(as(STRANGER), 'receipts/saved/lines/shared'), { nameUk: 'сир' }));
  });

  it("lets the other person fix the quantity and Pack size of a shared line, but not a deposit's", async () => {
    const theirs = doc(as(HIS), 'receipts/saved/lines/shared');
    await assertSucceeds(
      updateDoc(theirs, { qty: 3, packAmount: 105, packUnit: 'g', comparablePrice: 3175, comparableUnit: 'kg' }),
    );
    await assertSucceeds(
      updateDoc(theirs, { qty: 0.5, qtyUnit: 'kg', packAmount: null, packUnit: null, comparableUnit: 'kg' }),
    );
    await assertFails(updateDoc(theirs, { qty: 0 }));
    await assertFails(updateDoc(theirs, { qtyUnit: 'box' }));
    await assertFails(updateDoc(theirs, { packUnit: 'box' }));
    await assertFails(updateDoc(doc(as(HIS), 'receipts/saved/lines/personal'), { qty: 2 }));

    const bottle = line({ shared: true, deposit: true, comparablePrice: null, comparableUnit: null });
    await assertSucceeds(setDoc(doc(as(HER), 'receipts/saved/lines/bottle'), bottle));
    await assertSucceeds(updateDoc(doc(as(HIS), 'receipts/saved/lines/bottle'), { nameUk: 'пляшка' }));
    await assertFails(updateDoc(doc(as(HIS), 'receipts/saved/lines/bottle'), { qty: 2 }));
  });

  it('lets the other person move a shared line to an active shared Category', async () => {
    const theirs = doc(as(HIS), 'receipts/saved/lines/shared');
    await assertSucceeds(updateDoc(theirs, { categoryId: 'care' }));
    await assertFails(updateDoc(theirs, { categoryId: 'old' }));
    await assertFails(updateDoc(theirs, { categoryId: 'nope' }));
    await assertFails(updateDoc(doc(as(HIS), 'receipts/saved/lines/personal'), { categoryId: 'care' }));
  });

  it('lets the owner rename any line', async () => {
    await assertSucceeds(updateDoc(doc(as(HER), 'receipts/saved/lines/personal'), { nameUk: 'кефір' }));
  });
});
