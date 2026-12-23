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
    'ledgers/shared/categories/groceries': category('expense'),
    'ledgers/shared/categories/household': category('expense'),
    'ledgers/shared/categories/old': category('expense', true),
    'transactions/hers-shared': { ...draft({ shared: true }), createdAt: created, updatedAt: created },
    'transactions/his-shared': {
      ...draft({ owner: 'his', shared: true, categoryId: 'household' }),
      createdAt: created,
      updatedAt: created,
    },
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

describe('Tags (ZUS, PIT…)', () => {
  it('go only on a personal expense, and not too long', async () => {
    await assertSucceeds(setDoc(doc(as(HER), 'transactions/t1'), draft({ tag: 'ZUS' })));
    await assertFails(setDoc(doc(as(HER), 'transactions/t2'), draft({ tag: '' })));
    await assertFails(setDoc(doc(as(HER), 'transactions/t3'), draft({ tag: 'x'.repeat(31) })));
    await assertFails(setDoc(doc(as(HER), 'transactions/t4'), draft({ tag: 'ZUS', shared: true })));
    await assertFails(
      setDoc(doc(as(HER), 'transactions/t5'), draft({ tag: 'ZUS', kind: 'income', categoryId: 'salary' })),
    );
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

describe('Shared expenses', () => {
  const bump = { updatedAt: serverTimestamp() };

  it('can be created by either person, with a shared Category', async () => {
    await assertSucceeds(setDoc(doc(as(HER), 'transactions/s1'), draft({ shared: true, categoryId: 'household' })));
    await assertSucceeds(
      setDoc(doc(as(HIS), 'transactions/s2'), draft({ owner: 'his', shared: true, categoryId: 'household' })),
    );
  });

  it('must use a Category from the shared Ledger', async () => {
    // salary exists only in her personal Ledger
    await assertFails(setDoc(doc(as(HER), 'transactions/s'), draft({ shared: true, categoryId: 'salary' })));
    await assertFails(setDoc(doc(as(HER), 'transactions/s'), draft({ shared: true, categoryId: 'old' })));
  });

  it('can never be income', async () => {
    await assertFails(
      setDoc(doc(as(HER), 'transactions/s'), draft({ shared: true, kind: 'income', categoryId: 'groceries' })),
    );
  });

  it('are readable by the other person, one by one and by query', async () => {
    await assertSucceeds(getDoc(doc(as(HIS), 'transactions/hers-shared')));
    await assertSucceeds(
      getDocs(
        query(collection(as(HIS), 'transactions'), where('shared', '==', true), where('date', '>=', '2026-12-01')),
      ),
    );
  });

  it('can be edited by the other person: amount, date, Category and note', async () => {
    const ref = doc(as(HIS), 'transactions/hers-shared');
    await assertSucceeds(
      updateDoc(ref, { amount: 1234, date: '2026-12-07', categoryId: 'household', note: 'чек', ...bump }),
    );
  });

  it('can not be un-shared, re-owned or deleted by the other person', async () => {
    const ref = doc(as(HIS), 'transactions/hers-shared');
    await assertFails(updateDoc(ref, { shared: false, categoryId: 'groceries', ...bump }));
    await assertFails(updateDoc(ref, { owner: 'his', ...bump }));
    await assertFails(deleteDoc(ref));
  });

  it("can't move the other person's personal Transaction into the shared Ledger", async () => {
    await assertFails(updateDoc(doc(as(HIS), 'transactions/hers'), { shared: true, ...bump }));
  });

  it('can be un-shared and deleted by the Payer', async () => {
    const ref = doc(as(HER), 'transactions/hers-shared');
    await assertSucceeds(updateDoc(ref, { shared: false, ...bump }));
    await assertSucceeds(deleteDoc(ref));
  });

  it('switching Ledgers needs an active Category in the new one', async () => {
    // Her personal "old" is archived. Un-sharing into it is a new pick, not keeping one.
    await assertFails(
      updateDoc(doc(as(HER), 'transactions/hers-shared'), { shared: false, categoryId: 'old', ...bump }),
    );
  });
});

describe('moving between Categories', () => {
  it("moves the owner's and the shared Transactions in one batch", async () => {
    const db = as(HER);
    const batch = writeBatch(db);
    batch.update(doc(db, 'transactions/hers'), { categoryId: 'groceries', updatedAt: serverTimestamp() });
    batch.update(doc(db, 'transactions/his-shared'), { categoryId: 'groceries', updatedAt: serverTimestamp() });
    await assertSucceeds(batch.commit());
  });

  it("fails as a whole if it touches the other person's personal Transaction", async () => {
    const db = as(HER);
    const batch = writeBatch(db);
    batch.update(doc(db, 'transactions/hers'), { categoryId: 'groceries', updatedAt: serverTimestamp() });
    batch.update(doc(db, 'transactions/his'), { categoryId: 'groceries', updatedAt: serverTimestamp() });
    await assertFails(batch.commit());
  });
});

describe('Splits', () => {
  const bump = { updatedAt: serverTimestamp() };

  it('apply only to Shared expenses', async () => {
    await assertSucceeds(setDoc(doc(as(HER), 'transactions/sp1'), draft({ shared: true, split: 'half' })));
    await assertSucceeds(setDoc(doc(as(HER), 'transactions/sp2'), draft({ shared: true, split: 'all' })));
    await assertFails(setDoc(doc(as(HER), 'transactions/sp3'), draft({ split: 'half' })));
    await assertFails(setDoc(doc(as(HER), 'transactions/sp4'), draft({ shared: true, split: 'third' })));
  });

  it('save a split Expense and its Debt together, Payer as creditor', async () => {
    const db = as(HER);
    const batch = writeBatch(db);
    batch.set(doc(db, 'transactions/sp5'), draft({ shared: true, split: 'half', amount: 1000 }));
    batch.set(doc(db, 'debts/tx_sp5'), {
      debtor: 'his',
      creditor: 'her',
      amount: 500,
      note: 'Продукти',
      date: '2026-12-06',
      status: 'open',
      createdBy: 'her',
      repaidAt: null,
      createdAt: serverTimestamp(),
      transactionId: 'sp5',
    });
    await assertSucceeds(batch.commit());
  });

  it("leave a split Expense's amount, date and Split to the Payer", async () => {
    await seed({
      'transactions/split': { ...draft({ shared: true, split: 'half' }), createdAt: created, updatedAt: created },
    });
    const theirs = doc(as(HIS), 'transactions/split');
    await assertFails(updateDoc(theirs, { amount: 1, ...bump }));
    await assertFails(updateDoc(theirs, { date: '2026-12-07', ...bump }));
    await assertFails(updateDoc(theirs, { split: 'none', ...bump }));
    await assertSucceeds(updateDoc(theirs, { categoryId: 'household', note: 'ок', ...bump }));
    await assertSucceeds(updateDoc(doc(as(HER), 'transactions/split'), { amount: 2000, split: 'all', ...bump }));
  });
});

describe('products on a manual Expense', () => {
  /** A product as the app writes it, for an Expense dated 2026-12-06. */
  const product = (over: Record<string, unknown> = {}) => ({
    owner: 'her',
    shared: false,
    nameUk: 'молоко',
    qty: 2,
    qtyUnit: 'pcs',
    packAmount: 1,
    packUnit: 'l',
    total: 798,
    comparablePrice: 399,
    comparableUnit: 'l',
    store: 'Biedronka',
    date: '2026-12-06',
    ...over,
  });

  it('are written by the owner with a new Expense', async () => {
    const db = as(HER);
    const batch = writeBatch(db);
    const tx = doc(collection(db, 'transactions'));
    batch.set(tx, draft());
    batch.set(doc(tx, 'lines', 'p1'), product());
    await assertSucceeds(batch.commit());
  });

  it('follow the Expense: same sharing and date, never income or a Receipt', async () => {
    const db = as(HER);
    await assertFails(setDoc(doc(db, 'transactions/hers/lines/p1'), product({ shared: true })));
    await assertFails(setDoc(doc(db, 'transactions/hers/lines/p1'), product({ date: '2026-12-01' })));
    await assertSucceeds(setDoc(doc(db, 'transactions/hers/lines/p1'), product()));
    await assertSucceeds(setDoc(doc(db, 'transactions/hers-shared/lines/p1'), product({ shared: true })));
    await seed({
      'transactions/salary': {
        ...draft({ kind: 'income', categoryId: 'salary' }),
        createdAt: created,
        updatedAt: created,
      },
      'transactions/from-receipt': { ...draft({ receiptId: 'r1' }), createdAt: created, updatedAt: created },
    });
    await assertFails(setDoc(doc(db, 'transactions/salary/lines/p1'), product()));
    await assertFails(setDoc(doc(db, 'transactions/from-receipt/lines/p1'), product()));
  });

  it('are checked like Receipt lines', async () => {
    const db = as(HER);
    await assertFails(setDoc(doc(db, 'transactions/hers/lines/p1'), product({ nameUk: '' })));
    await assertFails(setDoc(doc(db, 'transactions/hers/lines/p1'), product({ qty: 0 })));
    await assertFails(setDoc(doc(db, 'transactions/hers/lines/p1'), product({ total: 1.5 })));
    await assertFails(setDoc(doc(db, 'transactions/hers/lines/p1'), product({ extra: 1 })));
  });

  it("belong to the Expense's owner only", async () => {
    await assertFails(setDoc(doc(as(HIS), 'transactions/hers-shared/lines/p1'), product({ shared: true })));
    await assertFails(
      setDoc(doc(as(HIS), 'transactions/hers-shared/lines/p1'), product({ owner: 'his', shared: true })),
    );
  });

  it('are seen by the other person too, private ones as well, for price history; never by strangers', async () => {
    await seed({
      'transactions/hers/lines/p1': product(),
      'transactions/hers-shared/lines/p2': product({ shared: true }),
    });
    await assertSucceeds(getDoc(doc(as(HIS), 'transactions/hers/lines/p1')));
    await assertSucceeds(getDoc(doc(as(HIS), 'transactions/hers-shared/lines/p2')));
    await assertSucceeds(getDocs(collectionGroup(as(HIS), 'lines')));
    await assertFails(getDoc(doc(as(STRANGER), 'transactions/hers/lines/p1')));
    await assertFails(getDocs(collectionGroup(as(STRANGER), 'lines')));
  });

  it('are deleted by the owner with the Expense', async () => {
    await seed({ 'transactions/hers/lines/p1': product() });
    await assertFails(deleteDoc(doc(as(HIS), 'transactions/hers/lines/p1')));
    const db = as(HER);
    const batch = writeBatch(db);
    batch.delete(doc(db, 'transactions/hers/lines/p1'));
    batch.delete(doc(db, 'transactions/hers'));
    await assertSucceeds(batch.commit());
  });
});

describe('amounts in another currency', () => {
  const eur = { currency: 'EUR', originalAmount: 1000, rate: 4.4395 };

  it('keep the code, the amount as entered and the rate together', async () => {
    const db = as(HER);
    await assertSucceeds(setDoc(doc(db, 'transactions/eur'), draft({ amount: 4440, ...eur })));
    await assertSucceeds(
      setDoc(
        doc(db, 'transactions/uah'),
        draft({
          kind: 'income',
          categoryId: 'salary',
          currency: 'UAH',
          originalAmount: 300000,
          rate: 0.0973,
          amount: 29190,
        }),
      ),
    );
    await assertFails(setDoc(doc(db, 'transactions/x1'), draft({ currency: 'EUR', originalAmount: 1000 })));
    await assertFails(setDoc(doc(db, 'transactions/x2'), draft({ originalAmount: 1000, rate: 4.4 })));
    await assertFails(setDoc(doc(db, 'transactions/x3'), draft({ ...eur, currency: 'PLN' })));
    await assertFails(setDoc(doc(db, 'transactions/x4'), draft({ ...eur, currency: 'euro' })));
    await assertFails(setDoc(doc(db, 'transactions/x5'), draft({ ...eur, originalAmount: 10.5 })));
    await assertFails(setDoc(doc(db, 'transactions/x6'), draft({ ...eur, rate: 0 })));
  });

  it('are never on an Expense from a Receipt', async () => {
    const db = as(HER);
    const batch = writeBatch(db);
    batch.set(doc(db, 'receipts/r9'), {
      owner: 'her',
      store: 'Lidl',
      date: '2026-12-06',
      total: 4440,
      hasShared: false,
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'transactions/from-r9'), draft({ receiptId: 'r9', ...eur }));
    await assertFails(batch.commit());
  });

  it("can be changed by the other person on a Shared expense that isn't split", async () => {
    await assertSucceeds(
      updateDoc(doc(as(HIS), 'transactions/hers-shared'), { amount: 4440, ...eur, updatedAt: serverTimestamp() }),
    );
  });
});
