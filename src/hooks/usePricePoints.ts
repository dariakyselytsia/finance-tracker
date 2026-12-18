import { useEffect, useState } from 'react';
import type { Firestore } from 'firebase/firestore';
import { loadPricePoints } from '../data/priceStore';
import type { PricePoint } from '../data/prices';
import type { Person } from '../data/types';

export type PricePointsState =
  { status: 'loading' } | { status: 'ready'; points: PricePoint[] } | { status: 'error'; message: string };

/**
 * Every price on your Receipts and Expenses with products, on shared ones, and
 * on the other person's of the same products; loaded once.
 */
export function usePricePoints(db: Firestore, who: Person): PricePointsState {
  const [state, setState] = useState<PricePointsState>({ status: 'loading' });
  useEffect(() => {
    let live = true;
    loadPricePoints(db, who).then(
      (points) => live && setState({ status: 'ready', points }),
      (err: unknown) =>
        live && setState({ status: 'error', message: err instanceof Error ? err.message : String(err) }),
    );
    return () => {
      live = false;
    };
  }, [db, who]);
  return state;
}
