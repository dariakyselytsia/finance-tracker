import { normalizeName, type Category, type CategoryKind } from './categories';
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
  /** What kind of Deduction it is (ZUS, PIT…); '' when none. */
  tag: string;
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
  /** Only on an expense in a Deduction Category; '' when none. */
  tag: string;
}

export const NOTE_MAX = 200;

/** The Ledger whose Categories the Transaction's `categoryId` refers to. */
export function categoryLedger(t: Pick<Transaction, 'shared' | 'owner'>): LedgerId {
  return t.shared ? 'shared' : t.owner;
}

/** Whether a Transaction is a Deduction: taken from income (taxes), not spent. */
export type IsDeduction = (t: Pick<Transaction, 'kind' | 'shared' | 'owner' | 'categoryId'>) => boolean;

export const NO_DEDUCTIONS: IsDeduction = () => false;

/** Expenses in a personal Category marked as a Deduction. */
export function deductionTest(categories: readonly Category[]): IsDeduction {
  const keys = new Set(
    categories.filter((c) => c.deduction && c.ledger !== 'shared').map((c) => `${c.ledger}/${c.id}`),
  );
  if (keys.size === 0) return NO_DEDUCTIONS;
  return (t) => t.kind === 'expense' && !t.shared && keys.has(`${t.owner}/${t.categoryId}`);
}

/** One kind of Deduction in a period: a Tag in a Category ('' when untagged). */
export interface DeductionPart {
  categoryId: string;
  tag: string;
  amount: Grosze;
}

/** Deductions summed per Category and Tag, largest first. */
export function deductionParts(txs: readonly Transaction[], isDeduction: IsDeduction): DeductionPart[] {
  const parts = new Map<string, DeductionPart>();
  for (const t of txs) {
    if (!isDeduction(t)) continue;
    const key = `${t.categoryId}|${t.tag.toLocaleLowerCase('uk')}`;
    const part = parts.get(key) ?? { categoryId: t.categoryId, tag: t.tag, amount: 0 };
    part.amount += t.amount;
    parts.set(key, part);
  }
  return [...parts.values()].sort((a, b) => b.amount - a.amount);
}

export interface Totals {
  /** Spent: Deductions are not in it. */
  expenses: Grosze;
  /** Net: what income leaves after Deductions. */
  income: Grosze;
  /** Income before Deductions. */
  gross: Grosze;
  deductions: DeductionPart[];
  /** income − expenses */
  balance: Grosze;
}

export function totals(txs: readonly Transaction[], isDeduction: IsDeduction = NO_DEDUCTIONS): Totals {
  let expenses = 0;
  let gross = 0;
  let taken = 0;
  for (const t of txs) {
    if (isDeduction(t)) taken += t.amount;
    else if (t.kind === 'expense') expenses += t.amount;
    else gross += t.amount;
  }
  const income = gross - taken;
  return { expenses, income, gross, deductions: deductionParts(txs, isDeduction), balance: income - expenses };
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
