import type { CategoryKind } from './categories';
import type { IsoDate } from './dates';
import type { Grosze } from './money';
import type { Person } from './types';

export interface Transaction {
  id: string;
  /** Whose personal Ledger the Transaction lives in. */
  owner: Person;
  kind: CategoryKind;
  amount: Grosze;
  date: IsoDate;
  /** In the owner's Ledger, or in the shared Ledger when `shared` is true. */
  categoryId: string;
  /** A Shared expense: also shown in the shared Ledger (step 4). */
  shared: boolean;
  note: string;
  /** Written locally but not yet confirmed by the server (e.g. offline). */
  pending: boolean;
}

/** What a person fills in on the Transaction form. */
export interface TransactionDraft {
  kind: CategoryKind;
  amount: Grosze;
  date: IsoDate;
  categoryId: string;
  note: string;
}

export const NOTE_MAX = 200;

export interface Totals {
  expenses: Grosze;
  income: Grosze;
  /** income − expenses */
  balance: Grosze;
}

export function totals(txs: readonly Transaction[]): Totals {
  let expenses = 0;
  let income = 0;
  for (const t of txs) {
    if (t.kind === 'expense') expenses += t.amount;
    else income += t.amount;
  }
  return { expenses, income, balance: income - expenses };
}

export interface CategoryShare {
  categoryId: string;
  amount: Grosze;
  /** 0..1 of all expenses in the list */
  share: number;
}

/** Expenses per Category, largest first. */
export function expenseBreakdown(txs: readonly Transaction[]): CategoryShare[] {
  const sums = new Map<string, Grosze>();
  let all = 0;
  for (const t of txs) {
    if (t.kind !== 'expense') continue;
    sums.set(t.categoryId, (sums.get(t.categoryId) ?? 0) + t.amount);
    all += t.amount;
  }
  return [...sums]
    .map(([categoryId, amount]) => ({ categoryId, amount, share: all ? amount / all : 0 }))
    .sort((a, b) => b.amount - a.amount);
}

export interface Day {
  date: IsoDate;
  transactions: Transaction[];
  /** income − expenses for the day */
  balance: Grosze;
}

/** Days newest first; within a day, Transactions keep the order they came in. */
export function groupByDay(txs: readonly Transaction[]): Day[] {
  const days = new Map<IsoDate, Transaction[]>();
  for (const t of txs) days.set(t.date, [...(days.get(t.date) ?? []), t]);
  return [...days]
    .sort(([a], [b]) => (a < b ? 1 : a > b ? -1 : 0))
    .map(([date, list]) => ({ date, transactions: list, balance: totals(list).balance }));
}
