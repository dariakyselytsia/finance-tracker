import { categoriesOf, OTHER_ID, type Category, type CategoryKind } from './categories';
import { toPln, type Original } from './currency';
import { isIsoDate, today, type IsoDate } from './dates';
import { AMOUNT_MAX, type Grosze } from './money';
import type { Split } from './split';
import { NOTE_MAX } from './transactions';
import type { LedgerId } from './types';

/** One payment read from a banking screenshot, a statement or an imported file, while it is reviewed. */
export interface BankRow {
  /** Stable React key; not stored. */
  key: string;
  /** Saved only when ticked. */
  include: boolean;
  /** Banking screenshots give only Expenses; an imported file can have income too. */
  kind: CategoryKind;
  date: IsoDate;
  amount: Grosze;
  /** The merchant or recipient; becomes the Expense's note. */
  merchant: string;
  /** The person's own Ledger or the shared one. */
  ledger: LedgerId;
  /** Only on the shared Ledger. */
  split: Split;
  categoryId: string;
  /**
   * What the bank showed the amount in, when it wasn't złoty. Until a rate
   * converts it (`original`), `amount` is still in that currency.
   */
  foreignCurrency: string | null;
  /** The amount as the bank showed it, once converted at a rate. */
  original: Original | null;
  /** A Deduction's Tag ("ZUS"), from an imported file; empty otherwise. */
  tag: string;
}

/** What the model is asked to return (amounts as printed). */
export interface ModelPayment {
  date?: unknown;
  amount?: unknown;
  currency?: unknown;
  merchant?: unknown;
  outgoing?: unknown;
  categoryId?: unknown;
}

let keySeq = 0;
export const newKey = () => `bank-${++keySeq}`;

const text = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');

const toGrosze = (v: unknown): Grosze => {
  const n = typeof v === 'number' ? v : Number(String(v ?? '').replace(',', '.'));
  return Number.isFinite(n) ? Math.min(Math.round(Math.abs(n) * 100), AMOUNT_MAX) : 0;
};

/**
 * Turns the model's answer into rows for review, those with an amount: money
 * going out, and with `incomes` money coming in too (to the person's own
 * Ledger, `who`: income is never shared). Unknown Categories become Other; a
 * missing date becomes today.
 */
export function rowsFromModel(
  raw: unknown,
  ledger: LedgerId,
  categories: readonly Category[],
  incomes: { who: LedgerId } | null = null,
): BankRow[] {
  const allowed = (l: LedgerId, kind: CategoryKind) =>
    new Set(
      categoriesOf(categories, l, kind)
        .filter((c) => !c.archived)
        .map((c) => c.id),
    );
  const expenseIds = allowed(ledger, 'expense');
  const incomeIds = incomes ? allowed(incomes.who, 'income') : new Set<string>();
  const list = Array.isArray(raw) ? (raw as ModelPayment[]) : [];
  return list
    .filter((p) => p && (p.outgoing !== false || incomes))
    .map((p): BankRow => {
      const currency = text(p.currency, 8).toUpperCase();
      const kind: CategoryKind = p.outgoing === false ? 'income' : 'expense';
      const ids = kind === 'income' ? incomeIds : expenseIds;
      return {
        key: newKey(),
        include: true,
        kind,
        date: typeof p.date === 'string' && isIsoDate(p.date) ? p.date : today(),
        amount: toGrosze(p.amount),
        merchant: text(p.merchant, NOTE_MAX),
        ledger: kind === 'income' && incomes ? incomes.who : ledger,
        split: 'none',
        categoryId: typeof p.categoryId === 'string' && ids.has(p.categoryId) ? p.categoryId : OTHER_ID[kind],
        foreignCurrency: /^[A-Z]{3}$/.test(currency) && currency !== 'PLN' ? currency : null,
        original: null,
        tag: '',
      };
    })
    .filter((r) => r.amount > 0);
}

/**
 * Moves a row to another Ledger. It keeps its Category when that Ledger has an
 * active one with the same id (the defaults do), otherwise it goes to Other.
 */
export function moveRow(row: BankRow, to: LedgerId, split: Split, categories: readonly Category[]): BankRow {
  const keeps = categoriesOf(categories, to, row.kind).some((c) => c.id === row.categoryId && !c.archived);
  return {
    ...row,
    ledger: to,
    split: to === 'shared' ? split : 'none',
    categoryId: keeps ? row.categoryId : OTHER_ID[row.kind],
    // A Tag is only on a personal Expense.
    tag: to === 'shared' ? '' : row.tag,
  };
}

/** Something already recorded that a payment could be. */
export interface Recorded {
  /** An Expense when left out. */
  kind?: CategoryKind;
  date: IsoDate;
  amount: Grosze;
  /** What to show: the Store of a Receipt, or an Expense's note. */
  label: string;
}

/** Card payments often show up on the bank a day after the till. */
const DAYS_APART = 1;

function daysBetween(a: IsoDate, b: IsoDate): number {
  return Math.abs(Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86_400_000;
}

/**
 * What each row may already be: a Receipt or Expense with the same amount
 * within a day, or an earlier row of the same import (overlapping screenshots).
 * Keyed by row key; rows that look new are left out.
 */
export function findDuplicates(rows: readonly BankRow[], recorded: readonly Recorded[]): Map<string, Recorded> {
  const out = new Map<string, Recorded>();
  rows.forEach((row, i) => {
    const near = (r: Recorded) =>
      (r.kind ?? 'expense') === row.kind && r.amount === row.amount && daysBetween(r.date, row.date) <= DAYS_APART;
    const known = recorded.find(near);
    if (known) {
      out.set(row.key, known);
      return;
    }
    const earlier = rows.slice(0, i).find((r) => r.kind === row.kind && r.amount === row.amount && r.date === row.date);
    if (earlier && earlier.merchant.toLowerCase() === row.merchant.toLowerCase())
      out.set(row.key, { kind: row.kind, date: earlier.date, amount: earlier.amount, label: 'вище в цьому ж імпорті' });
  });
  return out;
}

/** The date range to look for duplicates in, a day wider on each side. */
export function duplicateRange(rows: readonly BankRow[]): [from: IsoDate, to: IsoDate] | null {
  if (rows.length === 0) return null;
  const dates = rows.map((r) => r.date).sort();
  const shift = (d: IsoDate, days: number) =>
    new Date(Date.parse(`${d}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
  // `to` is exclusive.
  return [shift(dates[0], -DAYS_APART), shift(dates[dates.length - 1], DAYS_APART + 1)];
}

/** A payment in another currency converted to złoty at `rate`, keeping what the bank showed. */
export function withRate(row: BankRow, rate: number): BankRow {
  if (!row.foreignCurrency || row.original) return row;
  return {
    ...row,
    amount: toPln(row.amount, rate),
    original: { currency: row.foreignCurrency, amount: row.amount, rate },
  };
}
