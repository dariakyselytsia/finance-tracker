import { addMonths, monthOf, type Month } from './dates';
import { owed, type Debt } from './debts';
import type { Grosze } from './money';
import { categoryLedger, type Transaction } from './transactions';
import type { LedgerId, Person } from './types';

/** How many months the Overview shows at once. */
export const WINDOW = 12;

/**
 * The months of the window ending at `end`: twelve, or fewer when the first
 * Transaction is more recent than that, so nothing empty comes before it.
 */
export function windowMonths(end: Month, first: Month | null, count = WINDOW): Month[] {
  const start = first && first > addMonths(end, -(count - 1)) && first <= end ? first : addMonths(end, -(count - 1));
  const months: Month[] = [];
  for (let m = start; m <= end; m = addMonths(m, 1)) months.push(m);
  return months;
}

/** The window before, or null when it would start before the first Transaction. */
export function previousWindowEnd(months: readonly Month[], first: Month | null): Month | null {
  if (!first || months.length === 0 || first >= months[0]) return null;
  return addMonths(months[0], -1);
}

/** The window after, never past `current`; null when already there. */
export function nextWindowEnd(end: Month, current: Month, count = WINDOW): Month | null {
  if (end >= current) return null;
  const next = addMonths(end, count);
  return next > current ? current : next;
}

/**
 * Repaid Debts from a Split count in the Overview, in the month they were
 * repaid: income for the creditor, an expense for the debtor. Manual Debts
 * don't, since lending was never recorded as an expense.
 */
function repaidInMonth(debts: readonly Debt[], month: Month): Debt[] {
  return debts.filter((d) => d.linked && d.status === 'repaid' && d.repaidOn && monthOf(d.repaidOn) === month);
}

export interface MonthSummary {
  month: Month;
  /** Expenses as paid, plus Debts this person repaid. */
  expenses: Grosze;
  /** Income, plus Debts repaid to this person. */
  income: Grosze;
  /** income − expenses */
  balance: Grosze;
  /** Of `income`: Debts repaid to this person. */
  debtsIn: Grosze;
  /** Of `expenses`: Debts this person repaid. */
  debtsOut: Grosze;
  /** Shared Ledger only: what each person paid. */
  paid: Record<Person, Grosze>;
}

/** One summary per month of the window, for a personal Ledger or the shared one. */
export function monthSummaries(
  months: readonly Month[],
  txs: readonly Transaction[],
  debts: readonly Debt[],
  ledger: LedgerId,
): MonthSummary[] {
  const byMonth = new Map<Month, MonthSummary>(
    months.map((month) => [
      month,
      { month, expenses: 0, income: 0, balance: 0, debtsIn: 0, debtsOut: 0, paid: { her: 0, his: 0 } },
    ]),
  );
  for (const t of txs) {
    const s = byMonth.get(monthOf(t.date));
    if (!s) continue;
    if (t.kind === 'expense') {
      s.expenses += t.amount;
      if (t.shared) s.paid[t.owner] += t.amount;
    } else s.income += t.amount;
  }
  if (ledger !== 'shared') {
    for (const s of byMonth.values()) {
      for (const d of repaidInMonth(debts, s.month)) {
        // Only what was actually paid back; a part written off was never paid.
        if (d.creditor === ledger) s.debtsIn += owed(d);
        if (d.debtor === ledger) s.debtsOut += owed(d);
      }
      s.income += s.debtsIn;
      s.expenses += s.debtsOut;
    }
  }
  return [...byMonth.values()].map((s) => ({ ...s, balance: s.income - s.expenses }));
}

export interface CategoryTrend {
  /** Unique per row: "ledger/categoryId", or "debts" for repaid Debts. */
  key: string;
  /** Null for the repaid Debts row. */
  ledger: LedgerId | null;
  categoryId: string | null;
  total: Grosze;
  /** One amount per month of the window, in order. */
  perMonth: Grosze[];
}

/** Expenses per Category and month, largest total first; repaid Debts as their own row. */
export function categoryTrends(
  months: readonly Month[],
  txs: readonly Transaction[],
  summaries: readonly MonthSummary[],
): CategoryTrend[] {
  const index = new Map(months.map((m, i) => [m, i]));
  const rows = new Map<string, CategoryTrend>();
  for (const t of txs) {
    const i = index.get(monthOf(t.date));
    if (t.kind !== 'expense' || i === undefined) continue;
    const ledger = categoryLedger(t);
    const key = `${ledger}/${t.categoryId}`;
    let row = rows.get(key);
    if (!row) {
      row = { key, ledger, categoryId: t.categoryId, total: 0, perMonth: months.map(() => 0) };
      rows.set(key, row);
    }
    row.perMonth[i] += t.amount;
    row.total += t.amount;
  }
  const debts = summaries.map((s) => s.debtsOut);
  const debtTotal = debts.reduce((a, b) => a + b, 0);
  if (debtTotal > 0)
    rows.set('debts', { key: 'debts', ledger: null, categoryId: null, total: debtTotal, perMonth: debts });
  return [...rows.values()].sort((a, b) => b.total - a.total);
}

/** Change from one amount to the next as a whole percentage; null when there's nothing to compare with. */
export function percentChange(from: Grosze, to: Grosze): number | null {
  if (from === 0) return null;
  return Math.round(((to - from) / from) * 100);
}
