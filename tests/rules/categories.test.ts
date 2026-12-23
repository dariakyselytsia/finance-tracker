import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { HER, HIS, STRANGER, as, anonymous, resetRulesEnv, seed, setupRulesEnv, teardownRulesEnv } from './env';

const cat = (over: Record<string, unknown> = {}) => ({
  name: 'Продукти',
  kind: 'expense',
  archived: false,
  isOther: false,
  order: 1,
  ...over,
});

beforeAll(setupRulesEnv);
afterAll(teardownRulesEnv);
beforeEach(async () => {
  await resetRulesEnv();
  await seed({
    [`members/${HER}`]: { who: 'her' },
    [`members/${HIS}`]: { who: 'his' },
    'ledgers/her/categories/groceries': cat(),
    'ledgers/his/categories/groceries': cat(),
    'ledgers/shared/categories/groceries': cat(),
    'ledgers/her/categories/other-expense': cat({ name: 'Інше', isOther: true, order: 99 }),
  });
});

describe('reading Categories', () => {
  it("lets both people read every Ledger's Category names", async () => {
    await assertSucceeds(getDocs(collection(as(HER), 'ledgers/his/categories')));
    await assertSucceeds(getDocs(collection(as(HIS), 'ledgers/her/categories')));
    await assertSucceeds(getDocs(collection(as(HER), 'ledgers/shared/categories')));
  });

  it('hides them from strangers and signed-out visitors', async () => {
    await assertFails(getDocs(collection(as(STRANGER), 'ledgers/her/categories')));
    await assertFails(getDocs(collection(anonymous(), 'ledgers/her/categories')));
  });

  it('denies Ledgers that do not exist', async () => {
    await assertFails(getDocs(collection(as(HER), 'ledgers/ours/categories')));
  });
});

describe('writing Categories', () => {
  it('lets a person create in their own and the shared Ledger', async () => {
    await assertSucceeds(setDoc(doc(as(HER), 'ledgers/her/categories/new'), cat()));
    await assertSucceeds(setDoc(doc(as(HER), 'ledgers/shared/categories/new'), cat()));
  });

  it("denies writing to the other person's Ledger", async () => {
    await assertFails(setDoc(doc(as(HER), 'ledgers/his/categories/new'), cat()));
    await assertFails(updateDoc(doc(as(HER), 'ledgers/his/categories/groceries'), { name: 'Їжа' }));
    await assertFails(deleteDoc(doc(as(HER), 'ledgers/his/categories/groceries')));
  });

  it('denies income Categories in the shared Ledger', async () => {
    await assertFails(setDoc(doc(as(HER), 'ledgers/shared/categories/new'), cat({ kind: 'income' })));
    await assertSucceeds(setDoc(doc(as(HER), 'ledgers/her/categories/new'), cat({ kind: 'income' })));
  });

  it('rejects bad names and unknown fields', async () => {
    await assertFails(setDoc(doc(as(HER), 'ledgers/her/categories/new'), cat({ name: '' })));
    await assertFails(setDoc(doc(as(HER), 'ledgers/her/categories/new'), cat({ name: ' Їжа' })));
    await assertFails(setDoc(doc(as(HER), 'ledgers/her/categories/new'), cat({ name: 'x'.repeat(41) })));
    await assertFails(setDoc(doc(as(HER), 'ledgers/her/categories/new'), { ...cat(), color: 'red' }));
  });

  it('lets a Category be renamed and archived, but not change kind', async () => {
    const ref = doc(as(HER), 'ledgers/her/categories/groceries');
    await assertSucceeds(updateDoc(ref, { name: 'Їжа', archived: true }));
    await assertFails(updateDoc(ref, { kind: 'income' }));
  });

  it('lets an ordinary Category be deleted', async () => {
    await assertSucceeds(deleteDoc(doc(as(HER), 'ledgers/her/categories/groceries')));
  });
});

describe('Deduction Categories (taxes)', () => {
  it('can be a personal expense Category, with the Tags used in it', async () => {
    const ref = doc(as(HER), 'ledgers/her/categories/groceries');
    await assertSucceeds(updateDoc(ref, { deduction: true, tags: ['ZUS', 'PIT'] }));
    await assertSucceeds(updateDoc(ref, { deduction: false }));
    await assertSucceeds(
      setDoc(doc(as(HER), 'ledgers/her/categories/taxes'), cat({ name: 'Податки', deduction: true })),
    );
  });

  it("can't be shared, income or Other, and keeps its fields' types", async () => {
    await assertFails(updateDoc(doc(as(HER), 'ledgers/shared/categories/groceries'), { deduction: true }));
    await assertFails(
      setDoc(doc(as(HER), 'ledgers/her/categories/pay'), cat({ name: 'Зарплата', kind: 'income', deduction: true })),
    );
    await assertFails(updateDoc(doc(as(HER), 'ledgers/her/categories/other-expense'), { deduction: true }));
    await assertFails(updateDoc(doc(as(HER), 'ledgers/her/categories/groceries'), { deduction: 'yes' }));
    await assertFails(updateDoc(doc(as(HER), 'ledgers/her/categories/groceries'), { tags: 'ZUS' }));
  });
});

describe('Other', () => {
  it('can only be created at its fixed id', async () => {
    await assertSucceeds(
      setDoc(doc(as(HER), 'ledgers/her/categories/other-income'), cat({ name: 'Інше', kind: 'income', isOther: true })),
    );
    await assertFails(setDoc(doc(as(HER), 'ledgers/her/categories/new'), cat({ isOther: true })));
    // An ordinary Category can't squat on the fixed id.
    await assertFails(setDoc(doc(as(HIS), 'ledgers/his/categories/other-expense'), cat()));
  });

  it('can be reordered, but not renamed, archived or deleted', async () => {
    const ref = doc(as(HER), 'ledgers/her/categories/other-expense');
    await assertSucceeds(updateDoc(ref, { order: 5 }));
    await assertFails(updateDoc(ref, { name: 'Різне' }));
    await assertFails(updateDoc(ref, { archived: true }));
    await assertFails(deleteDoc(ref));
  });
});

describe('Ledger seed markers', () => {
  it('can be created for your own and the shared Ledger', async () => {
    await assertSucceeds(setDoc(doc(as(HER), 'ledgers/her'), { seededAt: serverTimestamp() }));
    await assertSucceeds(setDoc(doc(as(HER), 'ledgers/shared'), { seededAt: serverTimestamp() }));
    await assertSucceeds(getDoc(doc(as(HIS), 'ledgers/her')));
  });

  it("can't be created for the other person's or an unknown Ledger", async () => {
    await assertFails(setDoc(doc(as(HER), 'ledgers/his'), { seededAt: serverTimestamp() }));
    await assertFails(setDoc(doc(as(HER), 'ledgers/ours'), { seededAt: serverTimestamp() }));
    await assertFails(setDoc(doc(as(STRANGER), 'ledgers/shared'), { seededAt: serverTimestamp() }));
  });
});
