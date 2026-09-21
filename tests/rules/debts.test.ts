import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDocs, serverTimestamp, setDoc, Timestamp, updateDoc } from 'firebase/firestore';
import { HER, HIS, STRANGER, as, resetRulesEnv, seed, setupRulesEnv, teardownRulesEnv } from './env';

const created = Timestamp.fromDate(new Date('2026-12-01T10:00:00Z'));

const debt = (over: Record<string, unknown> = {}) => ({
  debtor: 'his',
  creditor: 'her',
  amount: 5000,
  note: 'кіно',
  date: '2026-12-06',
  status: 'open',
  createdBy: 'her',
  repaidAt: null,
  createdAt: serverTimestamp(),
  ...over,
});

beforeAll(setupRulesEnv);
afterAll(teardownRulesEnv);
beforeEach(async () => {
  await resetRulesEnv();
  await seed({
    [`members/${HER}`]: { who: 'her' },
    [`members/${HIS}`]: { who: 'his' },
    // He owes her; she recorded it.
    'debts/d1': { ...debt(), createdAt: created },
    // From Splits, both ways: she owes him 30 zł, he owes her 10 zł.
    'debts/tx_a': {
      ...debt({ debtor: 'her', creditor: 'his', createdBy: 'his', amount: 3000, transactionId: 'a' }),
      createdAt: created,
    },
    'debts/receipt_b': { ...debt({ amount: 1000, receiptId: 'b' }), createdAt: created },
  });
});

describe('Debts', () => {
  it('are visible to both, not to strangers', async () => {
    await assertSucceeds(getDocs(collection(as(HIS), 'debts')));
    await assertFails(getDocs(collection(as(STRANGER), 'debts')));
  });

  it('can be recorded by either person, either way round', async () => {
    await assertSucceeds(setDoc(doc(as(HIS), 'debts/n1'), debt({ createdBy: 'his' })));
    await assertSucceeds(setDoc(doc(as(HIS), 'debts/n2'), debt({ debtor: 'her', creditor: 'his', createdBy: 'his' })));
  });

  it('must be recorded honestly', async () => {
    await assertFails(setDoc(doc(as(HIS), 'debts/x'), debt()));
    await assertFails(setDoc(doc(as(HER), 'debts/x'), debt({ debtor: 'her', creditor: 'her' })));
    await assertFails(setDoc(doc(as(HER), 'debts/x'), debt({ status: 'repaid' })));
    await assertFails(setDoc(doc(as(HER), 'debts/x'), debt({ amount: 0 })));
  });

  it('are marked repaid, and back, only by the creditor', async () => {
    const repaid = { status: 'repaid', repaidAt: serverTimestamp() };
    await assertFails(updateDoc(doc(as(HIS), 'debts/d1'), repaid));
    await assertSucceeds(updateDoc(doc(as(HER), 'debts/d1'), repaid));
    await assertSucceeds(updateDoc(doc(as(HER), 'debts/d1'), { status: 'open', repaidAt: null }));
  });

  it('are edited only by whoever recorded them, while open', async () => {
    await assertFails(updateDoc(doc(as(HIS), 'debts/d1'), { amount: 1 }));
    await assertSucceeds(updateDoc(doc(as(HER), 'debts/d1'), { amount: 4000, note: 'кіно й попкорн' }));
    await assertFails(updateDoc(doc(as(HER), 'debts/d1'), { createdBy: 'his' }));
  });

  it('are deleted only by whoever recorded them', async () => {
    await assertFails(deleteDoc(doc(as(HIS), 'debts/d1')));
    await assertSucceeds(deleteDoc(doc(as(HER), 'debts/d1')));
  });
});

describe('writing off Debts from Splits', () => {
  const off = (writtenOff: number, status = 'open') => ({ status, writtenOff, writtenOffAt: serverTimestamp() });

  it('lets either person write off all or part of one', async () => {
    await assertSucceeds(updateDoc(doc(as(HER), 'debts/receipt_b'), off(1000, 'written-off')));
    await assertSucceeds(updateDoc(doc(as(HER), 'debts/tx_a'), off(1000)));
    await assertSucceeds(updateDoc(doc(as(HIS), 'debts/tx_a'), off(2000)));
  });

  it('closes a Debt as written off exactly when all of it is', async () => {
    await assertFails(updateDoc(doc(as(HIS), 'debts/receipt_b'), off(1000)));
    await assertFails(updateDoc(doc(as(HIS), 'debts/tx_a'), off(1000, 'written-off')));
    await assertFails(updateDoc(doc(as(HIS), 'debts/tx_a'), off(4000, 'written-off')));
  });

  it('only ever writes off more, and never a manual Debt', async () => {
    await assertSucceeds(updateDoc(doc(as(HIS), 'debts/tx_a'), off(2000)));
    await assertFails(updateDoc(doc(as(HIS), 'debts/tx_a'), off(1000)));
    await assertFails(updateDoc(doc(as(HIS), 'debts/d1'), off(5000, 'written-off')));
  });

  it('keeps a written-off Debt final', async () => {
    await assertSucceeds(updateDoc(doc(as(HIS), 'debts/receipt_b'), off(1000, 'written-off')));
    // Not reopened or marked repaid by the creditor, not edited by whoever recorded it.
    await assertFails(updateDoc(doc(as(HER), 'debts/receipt_b'), { status: 'open', repaidAt: null }));
    await assertFails(updateDoc(doc(as(HER), 'debts/receipt_b'), { status: 'repaid', repaidAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(as(HER), 'debts/receipt_b'), { amount: 900 }));
  });

  it('stops following its Expense once part of it is written off', async () => {
    await assertSucceeds(updateDoc(doc(as(HER), 'debts/tx_a'), off(1000)));
    await assertFails(updateDoc(doc(as(HIS), 'debts/tx_a'), { amount: 2500 }));
    // What is left can still be repaid.
    await assertSucceeds(updateDoc(doc(as(HIS), 'debts/tx_a'), { status: 'repaid', repaidAt: serverTimestamp() }));
  });

  it("can't be recorded as already written off", async () => {
    await assertFails(setDoc(doc(as(HER), 'debts/x'), debt({ writtenOff: 100, transactionId: 'x' })));
  });
});
