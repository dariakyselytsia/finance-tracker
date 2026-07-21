import { useEffect, useState } from 'react';
import type { Firestore } from 'firebase/firestore';
import type { Month } from '../data/dates';
import type { Transaction } from '../data/transactions';
import { subscribeMonth } from '../data/transactionStore';
import type { LedgerId } from '../data/types';

type Key = { month: Month; ledger: LedgerId };
export type MonthState =
  | ({ status: 'loading' } & Key)
  | ({ status: 'ready'; transactions: Transaction[] } & Key)
  | ({ status: 'error'; message: string } & Key);

/** Live Transactions of `ledger` in `month`. */
export function useMonthTransactions(db: Firestore, ledger: LedgerId, month: Month): MonthState {
  const [state, setState] = useState<MonthState>({ status: 'loading', month, ledger });

  useEffect(() => {
    setState({ status: 'loading', month, ledger });
    return subscribeMonth(
      db,
      ledger,
      month,
      (transactions) => setState({ status: 'ready', month, ledger, transactions }),
      (err) => setState({ status: 'error', month, ledger, message: err.message }),
    );
  }, [db, ledger, month]);

  // Never show another month's or Ledger's list under this heading.
  return state.month === month && state.ledger === ledger ? state : { status: 'loading', month, ledger };
}
