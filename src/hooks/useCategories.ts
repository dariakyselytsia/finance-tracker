import { useEffect, useState } from 'react';
import type { Firestore } from 'firebase/firestore';
import type { Category } from '../data/categories';
import { seedLedgers, subscribeCategories } from '../data/categoryStore';
import type { Person } from '../data/types';

export type CategoriesState =
  | { status: 'loading' }
  | { status: 'ready'; categories: Category[] }
  | { status: 'error'; message: string };

/** Seeds the default Categories if needed, then follows all Categories live. */
export function useCategories(db: Firestore, who: Person): CategoriesState {
  const [state, setState] = useState<CategoriesState>({ status: 'loading' });

  useEffect(() => {
    // Seeding needs the network; offline, the cached Categories still show and
    // seeding is retried on the next sign-in.
    seedLedgers(db, who).catch((err: unknown) => console.warn('Seeding Categories failed', err));

    return subscribeCategories(
      db,
      (categories) => setState({ status: 'ready', categories }),
      (err) => setState({ status: 'error', message: err.message }),
    );
  }, [db, who]);

  return state;
}
