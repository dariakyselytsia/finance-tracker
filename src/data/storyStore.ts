import { doc, getDoc, serverTimestamp, setDoc, type Firestore } from 'firebase/firestore';
import type { Month } from './dates';
import type { Story, StoryFacts } from './story';
import type { LedgerId, Person } from './types';

/** A month's story as saved: what Gemini wrote, and the facts it was written from. */
export interface SavedStory {
  story: Story;
  facts: StoryFacts;
}

const storyRef = (db: Firestore, ledger: LedgerId, month: Month) => doc(db, 'stories', `${ledger}_${month}`);

/** The saved story of a month and Ledger; null when there is none yet. */
export async function loadStory(db: Firestore, ledger: LedgerId, month: Month): Promise<SavedStory | null> {
  const snap = await getDoc(storyRef(db, ledger, month));
  if (!snap.exists()) return null;
  const v = snap.data();
  return { story: v.story as Story, facts: v.facts as StoryFacts };
}

/** Saves (or replaces) a month's story. Not awaited by callers: offline it resolves only once back online. */
export function saveStory(db: Firestore, who: Person, saved: SavedStory): Promise<void> {
  const { ledger, month } = saved.facts;
  // Firestore takes no undefined values; JSON drops them.
  const plain = JSON.parse(JSON.stringify(saved)) as SavedStory;
  return setDoc(storyRef(db, ledger, month), {
    ledger,
    month,
    story: plain.story,
    facts: plain.facts,
    createdAt: serverTimestamp(),
    createdBy: who,
  });
}
