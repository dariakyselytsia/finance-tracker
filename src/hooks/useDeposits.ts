import { useEffect, useState } from 'react';
import type { Firestore } from 'firebase/firestore';
import { subscribeDeposits, type Deposit } from '../data/deposits';
import type { Person } from '../data/types';

/** Live Deposits `who` can see; empty until loaded or on error. */
export function useDeposits(db: Firestore, who: Person): Deposit[] {
  const [deposits, setDeposits] = useState<Deposit[]>([]);
  useEffect(
    () =>
      subscribeDeposits(db, who, setDeposits, (err) => {
        console.warn('Deposits failed to load', err);
        setDeposits([]);
      }),
    [db, who],
  );
  return deposits;
}
