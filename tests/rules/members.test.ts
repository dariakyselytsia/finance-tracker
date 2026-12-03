import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, getDocs, setDoc, deleteDoc } from 'firebase/firestore';
import { HER, HIS, STRANGER, as, anonymous, seed, setupRulesEnv, teardownRulesEnv, resetRulesEnv } from './env';

beforeAll(setupRulesEnv);
afterAll(teardownRulesEnv);
beforeEach(async () => {
  await resetRulesEnv();
  await seed({ [`members/${HER}`]: { who: 'her' }, [`members/${HIS}`]: { who: 'his' } });
});

describe('members', () => {
  it('lets a member read their own membership', async () => {
    await assertSucceeds(getDoc(doc(as(HER), `members/${HER}`)));
  });

  it("hides the other member's membership", async () => {
    await assertFails(getDoc(doc(as(HER), `members/${HIS}`)));
  });

  it('lets a signed-in stranger learn they have no membership', async () => {
    await assertSucceeds(getDoc(doc(as(STRANGER), `members/${STRANGER}`)));
  });

  it('denies reading memberships when signed out', async () => {
    await assertFails(getDoc(doc(anonymous(), `members/${HER}`)));
  });

  it('denies listing members', async () => {
    await assertFails(getDocs(collection(as(HER), 'members')));
  });

  it('stops a stranger from granting themselves access', async () => {
    await assertFails(setDoc(doc(as(STRANGER), `members/${STRANGER}`), { who: 'her' }));
  });

  it('stops a member from changing or deleting their membership', async () => {
    await assertFails(setDoc(doc(as(HER), `members/${HER}`), { who: 'his' }));
    await assertFails(deleteDoc(doc(as(HER), `members/${HER}`)));
  });
});

describe('everything else', () => {
  it('is denied, even to members', async () => {
    await assertFails(getDoc(doc(as(HER), 'anything/else')));
    await assertFails(setDoc(doc(as(HER), 'anything/else'), { x: 1 }));
  });
});
