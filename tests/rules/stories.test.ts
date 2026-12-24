import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc, Timestamp } from 'firebase/firestore';
import { HER, HIS, STRANGER, as, resetRulesEnv, seed, setupRulesEnv, teardownRulesEnv } from './env';

const story = (ledger: string, month: string, who: string, over: Record<string, unknown> = {}) => ({
  ledger,
  month,
  story: { title: 'місяць кав', summary: 'Спокійний місяць.', cards: [] },
  facts: { spent: 120000 },
  createdAt: serverTimestamp(),
  createdBy: who,
  ...over,
});

const saved = (ledger: string, month: string, who: string) => ({
  ...story(ledger, month, who),
  createdAt: Timestamp.fromDate(new Date('2026-12-01T10:00:00Z')),
});

beforeAll(setupRulesEnv);
afterAll(teardownRulesEnv);
beforeEach(async () => {
  await resetRulesEnv();
  await seed({
    [`members/${HER}`]: { who: 'her' },
    [`members/${HIS}`]: { who: 'his' },
    'stories/her_2026-11': saved('her', '2026-11', 'her'),
    'stories/shared_2026-11': saved('shared', '2026-11', 'his'),
  });
});

describe('Month stories', () => {
  it('keep a personal one to its owner, and the shared one to both', async () => {
    await assertSucceeds(getDoc(doc(as(HER), 'stories/her_2026-11')));
    await assertFails(getDoc(doc(as(HIS), 'stories/her_2026-11')));
    await assertSucceeds(getDoc(doc(as(HER), 'stories/shared_2026-11')));
    await assertSucceeds(getDoc(doc(as(HIS), 'stories/shared_2026-11')));
    await assertFails(getDoc(doc(as(STRANGER), 'stories/shared_2026-11')));
  });

  it('can be looked for before one is made', async () => {
    await assertSucceeds(getDoc(doc(as(HIS), 'stories/his_2026-10')));
  });

  it('are never listed or deleted', async () => {
    await assertFails(getDocs(collection(as(HER), 'stories')));
    await assertFails(deleteDoc(doc(as(HER), 'stories/her_2026-11')));
  });

  it('are made for your own Ledger or the shared one, and made again', async () => {
    await assertSucceeds(setDoc(doc(as(HIS), 'stories/his_2026-11'), story('his', '2026-11', 'his')));
    await assertSucceeds(setDoc(doc(as(HER), 'stories/shared_2026-11'), story('shared', '2026-11', 'her')));
    await assertSucceeds(setDoc(doc(as(HER), 'stories/her_2026-11'), story('her', '2026-11', 'her')));
    await assertFails(setDoc(doc(as(HIS), 'stories/her_2026-11'), story('her', '2026-11', 'his')));
    await assertFails(setDoc(doc(as(STRANGER), 'stories/shared_2026-12'), story('shared', '2026-12', 'her')));
  });

  it('reject a wrong id, month, author or extra fields', async () => {
    await assertFails(setDoc(doc(as(HER), 'stories/her_2026-10'), story('her', '2026-11', 'her')));
    await assertFails(setDoc(doc(as(HER), 'stories/her_2026-13'), story('her', '2026-13', 'her')));
    await assertFails(setDoc(doc(as(HER), 'stories/her_2026-11'), story('her', '2026-11', 'his')));
    await assertFails(setDoc(doc(as(HER), 'stories/her_2026-11'), story('her', '2026-11', 'her', { extra: 1 })));
    await assertFails(setDoc(doc(as(HER), 'stories/her_2026-11'), story('her', '2026-11', 'her', { story: 'текст' })));
  });
});
