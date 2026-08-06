import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDocs, serverTimestamp, setDoc, Timestamp, updateDoc } from 'firebase/firestore';
import { HER, HIS, STRANGER, as, anonymous, resetRulesEnv, seed, setupRulesEnv, teardownRulesEnv } from './env';

const item = (over: Record<string, unknown> = {}) => ({
  text: 'молоко',
  qty: '2',
  done: false,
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
    'shopping/milk': { ...item(), createdAt: Timestamp.fromDate(new Date('2026-12-01T10:00:00Z')) },
  });
});

describe('Shopping list', () => {
  it('is shared by both and hidden from everyone else', async () => {
    await assertSucceeds(getDocs(collection(as(HIS), 'shopping')));
    await assertFails(getDocs(collection(as(STRANGER), 'shopping')));
    await assertFails(getDocs(collection(anonymous(), 'shopping')));
  });

  it('takes new items from either person', async () => {
    await assertSucceeds(setDoc(doc(as(HIS), 'shopping/bread'), item({ text: 'хліб', qty: '' })));
  });

  it('rejects empty, too long, already bought or odd items', async () => {
    await assertFails(setDoc(doc(as(HER), 'shopping/x'), item({ text: '' })));
    await assertFails(setDoc(doc(as(HER), 'shopping/x'), item({ text: 'x'.repeat(101) })));
    await assertFails(setDoc(doc(as(HER), 'shopping/x'), item({ done: true })));
    await assertFails(setDoc(doc(as(HER), 'shopping/x'), item({ price: 5 })));
  });

  it('lets either person tick, edit and remove items', async () => {
    const ref = doc(as(HIS), 'shopping/milk');
    await assertSucceeds(updateDoc(ref, { done: true }));
    await assertSucceeds(updateDoc(ref, { text: 'молоко 3,2%', qty: '1 л' }));
    await assertFails(updateDoc(ref, { createdAt: serverTimestamp() }));
    await assertSucceeds(deleteDoc(ref));
  });

  it('keeps strangers out of changes', async () => {
    await assertFails(updateDoc(doc(as(STRANGER), 'shopping/milk'), { done: true }));
    await assertFails(setDoc(doc(as(STRANGER), 'shopping/x'), item()));
  });
});
