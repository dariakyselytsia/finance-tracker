import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, setDoc, type Firestore } from 'firebase/firestore';

// Test uids. Only HER and HIS get members documents; STRANGER is any other
// signed-in Google account.
export const HER = 'her-uid';
export const HIS = 'his-uid';
export const STRANGER = 'stranger-uid';

let env: RulesTestEnvironment;

/** Connects to the emulator started by `firebase emulators:exec` (see npm run test:rules). */
export async function setupRulesEnv(): Promise<void> {
  env = await initializeTestEnvironment({
    projectId: 'demo-finance-tracker',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
}

export async function teardownRulesEnv(): Promise<void> {
  await env?.cleanup();
}

export async function resetRulesEnv(): Promise<void> {
  await env.clearFirestore();
}

/** Firestore as seen by a signed-in user. */
export function as(uid: string): Firestore {
  return env.authenticatedContext(uid).firestore() as unknown as Firestore;
}

/** Firestore as seen by someone who is not signed in. */
export function anonymous(): Firestore {
  return env.unauthenticatedContext().firestore() as unknown as Firestore;
}

/** Writes documents bypassing the rules, keyed by document path. */
export async function seed(docs: Record<string, Record<string, unknown>>): Promise<void> {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore() as unknown as Firestore;
    for (const [path, data] of Object.entries(docs)) await setDoc(doc(db, path), data);
  });
}
