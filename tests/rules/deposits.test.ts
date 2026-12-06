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
  writeBatch,
} from 'firebase/firestore';
import { HER, HIS, STRANGER, as, resetRulesEnv, seed, setupRulesEnv, teardownRulesEnv } from './env';

const created = Timestamp.fromDate(new Date('2026-12-01T10:00:00Z'));

const deposit = (over: Record<string, unknown> = {}) => ({
  owner: 'her',
  shared: false,
  amount: 50,
  store: 'Biedronka',
  date: '2026-12-06',
  receiptId: 'r1',
  status: 'open',
  returnedAt: null,
  returnedBy: null,
  createdAt: serverTimestamp(),
  ...over,
});

const stored = (over: Record<string, unknown> = {}) => ({ ...deposit(over), createdAt: created });

const returned = () => ({ status: 'returned', returnedAt: serverTimestamp(), returnedBy: 'his' });

beforeAll(setupRulesEnv);
afterAll(teardownRulesEnv);
beforeEach(async () => {
  await resetRulesEnv();
  await seed({
    [`members/${HER}`]: { who: 'her' },
    [`members/${HIS}`]: { who: 'his' },
    'receipts/r1': { owner: 'her', store: 'Biedronka', date: '2026-12-06', total: 549, hasShared: true, createdAt: created },
    'deposits/hers': stored(),
    'deposits/shared': stored({ shared: true }),
  });
});

describe('creating Deposits', () => {
  it('comes with a Receipt, in the same batch', async () => {
    const db = as(HER);
    const batch = writeBatch(db);
    batch.set(doc(db, 'receipts/r2'), {
      owner: 'her',
      store: 'Lidl',
      date: '2026-12-06',
      total: 100,
      hasShared: false,
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'deposits/new'), deposit({ receiptId: 'r2', store: 'Lidl' }));
    await assertSucceeds(batch.commit());
  });

  it("can't hang on someone else's Receipt, start returned, or belong to the other person", async () => {
    await assertFails(setDoc(doc(as(HIS), 'deposits/x'), deposit({ owner: 'his' })));
    await assertFails(setDoc(doc(as(HER), 'deposits/x'), deposit(returned())));
    await assertFails(setDoc(doc(as(HER), 'deposits/x'), deposit({ owner: 'his' })));
    await assertFails(setDoc(doc(as(HER), 'deposits/x'), deposit({ amount: 0 })));
  });
});

describe('seeing Deposits', () => {
  it('shows a personal Deposit only to its owner, a shared one to both', async () => {
    await assertSucceeds(getDoc(doc(as(HER), 'deposits/hers')));
    await assertFails(getDoc(doc(as(HIS), 'deposits/hers')));
    await assertSucceeds(getDoc(doc(as(HIS), 'deposits/shared')));
    await assertSucceeds(getDocs(query(collection(as(HIS), 'deposits'), where('shared', '==', true))));
    await assertFails(getDoc(doc(as(STRANGER), 'deposits/shared')));
  });
});

describe('returning Deposits', () => {
  it('lets either person mark a shared Deposit returned, and back', async () => {
    const ref = doc(as(HIS), 'deposits/shared');
    await assertSucceeds(updateDoc(ref, returned()));
    await assertSucceeds(updateDoc(ref, { status: 'open', returnedAt: null, returnedBy: null }));
  });

  it("records who returned it, and nothing else changes", async () => {
    await assertFails(
      updateDoc(doc(as(HIS), 'deposits/shared'), { ...returned(), returnedBy: 'her' }),
    );
    await assertFails(updateDoc(doc(as(HIS), 'deposits/shared'), { ...returned(), amount: 1 }));
  });

  it("hides the other person's personal Deposit from changes", async () => {
    await assertFails(updateDoc(doc(as(HIS), 'deposits/hers'), returned()));
    await assertFails(deleteDoc(doc(as(HIS), 'deposits/shared')));
    await assertSucceeds(deleteDoc(doc(as(HER), 'deposits/hers')));
  });
});
