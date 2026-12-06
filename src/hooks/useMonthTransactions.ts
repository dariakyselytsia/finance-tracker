import { useEffect, useState } from 'react';
import type { Firestore } from 'firebase/firestore';
import type { Month } from '../data/dates';
import type { Transaction } from '../data/transactions';
import { subscribeMonth } from '../data/transactionStore';
import type { Person } from '../data/types';

export type MonthState =
  | { status: 'loading'; month: Month }
  | { status: 'ready'; month: Month; transactions: Transaction[] }
  | { status: 'error'; month: Month; message: string };

/** Live Transactions of `owner`'s personal Ledger in `month`. */
export function useMonthTransactions(db: Firestore, owner: Person, month: Month): MonthState {
  const [state, setState] = useState<MonthState>({ status: 'loading', month });

  useEffect(() => {
    setState({ status: 'loading', month });
    return subscribeMonth(
      db,
      owner,
      month,
      (transactions) => setState({ status: 'ready', month, transactions }),
      (err) => setState({ status: 'error', month, message: err.message }),
    );
  }, [db, owner, month]);

  // Never show the previous month's list under the new month's heading.
  return state.month === month ? state : { status: 'loading', month };
}
