import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import {
  collection,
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
} from 'firebase/firestore';
import { HER, HIS, STRANGER, as, resetRulesEnv, seed, setupRulesEnv, teardownRulesEnv } from './env';

const category = (kind: string, archived = false) => ({ name: 'X', kind, archived, isOther: false, order: 1 });

/** A new Transaction as the app writes it. */
const draft = (over: Record<string, unknown> = {}) => ({
  owner: 'her',
  kind: 'expense',
  amount: 4550,
  date: '2026-12-06',
  categoryId: 'groceries',
  shared: false,
  note: '',
  createdAt: serverTimestamp(),
  updatedAt: serverTimestamp(),
  ...over,
});

const created = Timestamp.fromDate(new Date('2026-12-01T10:00:00Z'));

beforeAll(setupRulesEnv);
afterAll(teardownRulesEnv);
beforeEach(async () => {
  await resetRulesEnv();
  await seed({
    [`members/${HER}`]: { who: 'her' },
    [`members/${HIS}`]: { who: 'his' },
    'ledgers/her/categories/groceries': category('expense'),
    'ledgers/her/categories/salary': category('income'),
    'ledgers/her/categories/old': category('expense', true),
    'ledgers/his/categories/groceries': category('expense'),
    'transactions/hers': { ...draft(), createdAt: created, updatedAt: created },
    'transactions/his': { ...draft({ owner: 'his' }), createdAt: created, updatedAt: created },
    'transactions/hers-old': { ...draft({ categoryId: 'old' }), createdAt: created, updatedAt: created },
  });
});

describe('reading Transactions', () => {
  it('lets the owner read their own', async () => {
    await assertSucceeds(getDoc(doc(as(HER), 'transactions/hers')));
    await assertSucceeds(getDocs(query(collection(as(HER), 'transactions'), where('owner', '==', 'her'))));
  });

  it("hides the other person's personal Transactions", async () => {
    await assertFails(getDoc(doc(as(HER), 'transactions/his')));
    await assertFails(getDocs(query(collection(as(HER), 'transactions'), where('owner', '==', 'his'))));
    await assertFails(getDocs(collection(as(HER), 'transactions')));
  });

  it('allows the query for Shared expenses', async () => {
    await assertSucceeds(getDocs(query(collection(as(HER), 'transactions'), where('shared', '==', true))));
  });

  it('hides everything from strangers', async () => {
    await assertFails(getDoc(doc(as(STRANGER), 'transactions/hers')));
  });
});

describe('creating Transactions', () => {
  it('lets a person add an expense and an income to their own Ledger', async () => {
    await assertSucceeds(setDoc(doc(as(HER), 'transactions/new1'), draft()));
    await assertSucceeds(
      setDoc(doc(as(HER), 'transactions/new2'), draft({ kind: 'income', categoryId: 'salary', amount: 500000 })),
    );
  });

  it("denies writing into the other person's Ledger", async () => {
    await assertFails(setDoc(doc(as(HER), 'transactions/new'), draft({ owner: 'his' })));
  });

  it('denies Shared expenses until step 4', async () => {
    await assertFails(setDoc(doc(as(HER), 'transactions/new'), draft({ shared: true })));
  });

  it('requires an existing, matching, active Category', async () => {
    await assertFails(setDoc(doc(as(HER), 'transactions/new'), draft({ categoryId: 'nope' })));
    await assertFails(setDoc(doc(as(HER), 'transactions/new'), draft({ categoryId: 'salary' })));
    await assertFails(setDoc(doc(as(HER), 'transactions/new'), draft({ categoryId: 'old' })));
  });

  it('rejects bad amounts, dates, notes and extra fields', async () => {
    const bad = [
      { amount: 0 },
      { amount: -100 },
      { amount: 12.5 },
      { amount: 100000001 },
      { date: '6.12.2026' },
      { note: 'x'.repeat(201) },
      { color: 'red' },
    ];
    for (const over of bad) await assertFails(setDoc(doc(as(HER), 'transactions/new'), draft(over)));
  });

  it('requires server timestamps', async () => {
    await assertFails(setDoc(doc(as(HER), 'transactions/new'), draft({ createdAt: created })));
  });
});

describe('changing Transactions', () => {
  it('lets the owner edit and delete', async () => {
    const ref = doc(as(HER), 'transactions/hers');
    await assertSucceeds(updateDoc(ref, { amount: 999, note: 'хліб', updatedAt: serverTimestamp() }));
    await assertSucceeds(deleteDoc(ref));
  });

  it('keeps createdAt and the owner fixed', async () => {
    const ref = doc(as(HER), 'transactions/hers');
    await assertFails(updateDoc(ref, { createdAt: serverTimestamp(), updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(ref, { owner: 'his', updatedAt: serverTimestamp() }));
  });

  it('lets a Transaction keep its archived Category, but not move into one', async () => {
    await assertSucceeds(
      updateDoc(doc(as(HER), 'transactions/hers-old'), { amount: 100, updatedAt: serverTimestamp() }),
    );
    await assertFails(
      updateDoc(doc(as(HER), 'transactions/hers'), { categoryId: 'old', updatedAt: serverTimestamp() }),
    );
  });

  it("denies editing or deleting the other person's", async () => {
    const ref = doc(as(HER), 'transactions/his');
    await assertFails(updateDoc(ref, { amount: 1, updatedAt: serverTimestamp() }));
    await assertFails(deleteDoc(ref));
  });
});
