import { normalizeName, type CategoryKind } from './categories';
import type { Original } from './currency';
import type { IsoDate } from './dates';
import type { Grosze } from './money';
import type { Split } from './split';
import type { LedgerId, Person } from './types';

export interface Transaction {
  id: string;
  /** Whose personal Ledger the Transaction lives in. */
  owner: Person;
  kind: CategoryKind;
  /** Always in złoty: what every total adds up. */
  amount: Grosze;
  /** What was entered when it wasn't złoty; `amount` is its value in złoty. */
  original: Original | null;
  date: IsoDate;
  /** In the owner's Ledger, or in the shared Ledger when `shared` is true. */
  categoryId: string;
  /** A Shared expense: also shown in the shared Ledger, paid by `owner`. Never income. */
  shared: boolean;
  /** How a Shared expense is divided; always 'none' for a personal one. */
  split: Split;
  note: string;
  /** Set when the Expense was made from a Receipt; it then changes only through the Receipt. */
  receiptId: string | null;
  /** Written locally but not yet confirmed by the server (e.g. offline). */
  pending: boolean;
}

/** What a person fills in on the Transaction form. */
export interface TransactionDraft {
  kind: CategoryKind;
  /** In złoty. */
  amount: Grosze;
  original: Original | null;
  date: IsoDate;
  categoryId: string;
  /** Only expenses can be shared. */
  shared: boolean;
  /** Only Shared expenses can be split. */
  split: Split;
  note: string;
}

export const NOTE_MAX = 200;

/** The Ledger whose Categories the Transaction's `categoryId` refers to. */
export function categoryLedger(t: Pick<Transaction, 'shared' | 'owner'>): LedgerId {
  return t.shared ? 'shared' : t.owner;
}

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
  /** Personal and shared Categories can share an id, so the Ledger is part of the key. */
  ledger: LedgerId;
  categoryId: string;
  amount: Grosze;
  /** 0..1 of all expenses in the list */
  share: number;
}

/** Expenses per Category, largest first. */
export function expenseBreakdown(txs: readonly Transaction[]): CategoryShare[] {
  const sums = new Map<string, CategoryShare>();
  let all = 0;
  for (const t of txs) {
    if (t.kind !== 'expense') continue;
    const ledger = categoryLedger(t);
    const key = `${ledger}/${t.categoryId}`;
    const entry = sums.get(key) ?? { ledger, categoryId: t.categoryId, amount: 0, share: 0 };
    entry.amount += t.amount;
    sums.set(key, entry);
    all += t.amount;
  }
  return [...sums.values()].map((e) => ({ ...e, share: all ? e.amount / all : 0 })).sort((a, b) => b.amount - a.amount);
}

/** One bar of "Expenses by Category": a Category, or a personal and a shared one with the same name. */
export interface CategoryBar {
  key: string;
  personal: CategoryShare | null;
  shared: CategoryShare | null;
  amount: Grosze;
  /** 0..1 of all expenses in the list */
  share: number;
}

/**
 * Puts a personal Category and the shared one with the same name (ignoring
 * case and spaces) into one bar, largest first. Same-named Categories are the
 * same thing to a person, whichever Ledger's set they come from.
 */
export function categoryBars(
  breakdown: readonly CategoryShare[],
  nameOf: (ledger: LedgerId, categoryId: string) => string,
): CategoryBar[] {
  const bars = new Map<string, CategoryBar>();
  for (const b of breakdown) {
    const side = b.ledger === 'shared' ? 'shared' : 'personal';
    const byName = `name:${normalizeName(nameOf(b.ledger, b.categoryId)).toLocaleLowerCase('uk')}`;
    // Two Categories from the same side never share a bar.
    const key = bars.get(byName)?.[side] ? `${b.ledger}/${b.categoryId}` : byName;
    const bar = bars.get(key) ?? { key, personal: null, shared: null, amount: 0, share: 0 };
    bar[side] = b;
    bar.amount += b.amount;
    bar.share += b.share;
    bars.set(key, bar);
  }
  return [...bars.values()].sort((a, b) => b.amount - a.amount);
}

/** How much each person paid for the Shared expenses in the list. */
export function paidBy(txs: readonly Transaction[]): Record<Person, Grosze> {
  const paid: Record<Person, Grosze> = { her: 0, his: 0 };
  for (const t of txs) if (t.shared && t.kind === 'expense') paid[t.owner] += t.amount;
  return paid;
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
