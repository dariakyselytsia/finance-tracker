import { useEffect, useMemo, useState } from 'react';
import type { Firestore } from 'firebase/firestore';
import { addMonths, monthOf, monthRange, type Month } from '../data/dates';
import { subscribeDebts, type Debt } from '../data/debts';
import { categoryTrends, monthSummaries, windowMonths, type CategoryTrend, type MonthSummary } from '../data/overview';
import type { Transaction } from '../data/transactions';
import { subscribeFirstDate, subscribeRange } from '../data/transactionStore';
import type { LedgerId } from '../data/types';

export type OverviewState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | {
      status: 'ready';
      months: Month[];
      /** The month of the Ledger's first Transaction; null when it has none. */
      first: Month | null;
      summaries: MonthSummary[];
      trends: CategoryTrend[];
      /** The window's Transactions, without Shared expenses when they are hidden. */
      txs: Transaction[];
      /** Every Debt, both people's. */
      debts: Debt[];
    };

type Range = { key: string; txs: Transaction[] } | { key: string; error: string };

/**
 * Twelve months of a Ledger ending at `end`, live: totals per month and
 * Expenses per Category. `hideShared` leaves out Shared expenses, as the
 * Ledger's filter does. The window always loads twelve months; the first
 * Transaction only trims what is shown.
 */
export function useOverview(db: Firestore, ledger: LedgerId, end: Month, hideShared: boolean): OverviewState {
  const [first, setFirst] = useState<{ ledger: LedgerId; month: Month | null } | null>(null);
  const [range, setRange] = useState<Range | null>(null);
  const [debts, setDebts] = useState<Debt[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const key = `${ledger}|${end}`;

  useEffect(
    () =>
      subscribeFirstDate(
        db,
        ledger,
        (date) => setFirst({ ledger, month: date ? monthOf(date) : null }),
        (err) => setError(err.message),
      ),
    [db, ledger],
  );

  useEffect(() => {
    const [from] = monthRange(addMonths(end, -11));
    const [, to] = monthRange(end);
    return subscribeRange(
      db,
      ledger,
      from,
      to,
      (txs) => setRange({ key, txs }),
      (err) => setRange({ key, error: err.message }),
    );
  }, [db, ledger, end, key]);

  // Repaid Debts count only in a personal Ledger; monthSummaries leaves them out of the shared one.
  useEffect(() => subscribeDebts(db, setDebts, (err) => setError(err.message)), [db]);

  return useMemo<OverviewState>(() => {
    if (error) return { status: 'error', message: error };
    if (range && 'error' in range && range.key === key) return { status: 'error', message: range.error };
    if (!first || first.ledger !== ledger || !range || range.key !== key || !('txs' in range) || !debts)
      return { status: 'loading' };
    const months = windowMonths(end, first.month);
    const txs = hideShared && ledger !== 'shared' ? range.txs.filter((t) => !t.shared) : range.txs;
    const summaries = monthSummaries(months, txs, debts, ledger);
    const trends = categoryTrends(months, txs, summaries);
    return { status: 'ready', months, first: first.month, summaries, trends, txs, debts };
  }, [error, range, key, first, ledger, debts, end, hideShared]);
}
