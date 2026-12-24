import { monthOf, monthRange, type IsoDate, type Month } from './dates';
import type { Debt } from './debts';
import type { Grosze } from './money';
import { USUAL_MONTHS } from './overview';
import type { PricePoint } from './prices';
import type { ComparableUnit } from './receipts';
import { categoryLedger, type Transaction } from './transactions';
import type { LedgerId, Person } from './types';

/** How many days `month` has. */
export function daysIn(month: Month): number {
  const [y, m] = month.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}

/** Expenses per day of `month`, the 1st first. */
export function dailyExpenses(txs: readonly Transaction[], month: Month): Grosze[] {
  const days: Grosze[] = Array(daysIn(month)).fill(0);
  for (const t of txs)
    if (t.kind === 'expense' && monthOf(t.date) === month) days[Number(t.date.slice(8)) - 1] += t.amount;
  return days;
}

const running = (values: readonly Grosze[]) => {
  let sum = 0;
  return values.map((v) => (sum += v));
};

export interface Pace {
  /** Spent so far by each day of the month; null after `today` in the current month. */
  now: (Grosze | null)[];
  /** The same for the usual month: running totals of up to USUAL_MONTHS months before, averaged; null when there are none. */
  usual: Grosze[] | null;
  /** How many months make the usual one. */
  usualMonths: number;
}

/**
 * Month `i` of `months` spent day by day, beside the usual month. A shorter
 * month before keeps its last total for the days it doesn't have.
 */
export function pace(txs: readonly Transaction[], months: readonly Month[], i: number, today: IsoDate): Pace {
  const month = months[i];
  const days = daysIn(month);
  const upTo = monthOf(today) === month ? Number(today.slice(8)) : days;
  const now = running(dailyExpenses(txs, month)).map((v, d) => (d < upTo ? v : null));
  const before = months.slice(Math.max(0, i - USUAL_MONTHS), i).map((m) => running(dailyExpenses(txs, m)));
  const usual = before.length
    ? Array.from({ length: days }, (_, d) =>
        Math.round(before.reduce((a, r) => a + r[Math.min(d, r.length - 1)], 0) / before.length),
      )
    : null;
  return { now, usual, usualMonths: before.length };
}

/** The day of the month (1-based) from which a forecast is worth showing. */
export const FORECAST_FROM_DAY = 5;

export interface Forecast {
  /** Where the month ends at this pace. */
  end: Grosze;
  /** What the usual month ends at; null when there is none. */
  usualEnd: Grosze | null;
  /** The projection by day: from today (the spent sum) to the month's end, null before today. */
  line: (Grosze | null)[];
}

/**
 * Where a month still going ends at its pace: what is spent so far, plus what
 * the usual month spends on the days left (so the rent paid on the 1st isn't
 * counted again every week); with no usual month, the daily average so far.
 * Null for a finished month, and before FORECAST_FROM_DAY.
 */
export function forecast(p: Pace): Forecast | null {
  const days = p.now.length;
  const d = p.now.findIndex((v) => v === null) - 1;
  if (d < 0 || d + 1 < FORECAST_FROM_DAY) return null;
  const spent = p.now[d]!;
  const usual = p.usual;
  const line = p.now.map((_, k) =>
    k < d ? null : usual ? spent + usual[k] - usual[d] : Math.round((spent / (d + 1)) * (k + 1)),
  );
  return { end: line[days - 1]!, usualEnd: usual ? usual[days - 1] : null, line };
}

export interface Weekday {
  total: Grosze;
  /** How many of this weekday fall in the period. */
  days: number;
  average: Grosze;
}

/** Expenses per weekday, Monday first, averaged over the days from `from` to `to` (both included). */
export function weekdayAverages(txs: readonly Transaction[], from: IsoDate, to: IsoDate): Weekday[] {
  const week: Weekday[] = Array.from({ length: 7 }, () => ({ total: 0, days: 0, average: 0 }));
  const weekday = (date: IsoDate) => {
    const [y, m, d] = date.split('-').map(Number);
    return (new Date(y, m - 1, d).getDay() + 6) % 7;
  };
  const [y, m, d] = from.split('-').map(Number);
  for (const day = new Date(y, m - 1, d); ; day.setDate(day.getDate() + 1)) {
    const iso = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
    if (iso > to) break;
    week[(day.getDay() + 6) % 7].days++;
  }
  for (const t of txs)
    if (t.kind === 'expense' && t.date >= from && t.date <= to) week[weekday(t.date)].total += t.amount;
  for (const w of week) w.average = w.days ? Math.round(w.total / w.days) : 0;
  return week;
}

export interface Recurring {
  key: string;
  ledger: LedgerId;
  categoryId: string;
  /** The note as last written; empty when the payments have none. */
  note: string;
  /** Its usual amount: the median. */
  amount: Grosze;
  /** In how many months of the window it was paid. */
  months: number;
  last: IsoDate;
}

/** Notes that differ only in case, spacing or numbers ("Netflix 12/2026") are one payment. */
const noteKey = (note: string) =>
  note
    .toLocaleLowerCase('uk')
    .replace(/[\d.,/:-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const median = (values: readonly number[]) => {
  const s = [...values].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : Math.round((s[mid - 1] + s[mid]) / 2);
};

/**
 * Payments that come back month after month for about the same amount: one
 * Category and note, in at least three months of the window and one of its
 * last two, about once a month, mostly within a fifth of their median
 * (within 5% when there's no note, as only the amount tells it from shopping).
 * Expenses from Receipts are shopping, not payments, and are left out.
 */
export function recurringPayments(txs: readonly Transaction[], months: readonly Month[]): Recurring[] {
  const recent = new Set(months.slice(-2));
  const inWindow = new Set(months);
  const groups = new Map<string, Transaction[]>();
  for (const t of txs) {
    if (t.kind !== 'expense' || t.receiptId || !inWindow.has(monthOf(t.date))) continue;
    const key = `${categoryLedger(t)}/${t.categoryId}/${noteKey(t.note)}`;
    groups.set(key, [...(groups.get(key) ?? []), t]);
  }
  const found: Recurring[] = [];
  for (const [key, list] of groups) {
    const paidIn = new Set(list.map((t) => monthOf(t.date)));
    if (paidIn.size < 3 || list.length > paidIn.size * 1.5 || ![...paidIn].some((m) => recent.has(m))) continue;
    const amount = median(list.map((t) => t.amount));
    // Without a note only the amount tells a payment from shopping, so it has to be nearly the same.
    const spread = list[0].note.trim() ? 0.2 : 0.05;
    const steady = list.filter((t) => Math.abs(t.amount - amount) <= amount * spread).length;
    if (steady < list.length * 0.75) continue;
    const last = list.reduce((a, t) => (t.date > a.date ? t : a));
    found.push({
      key,
      ledger: categoryLedger(last),
      categoryId: last.categoryId,
      note: last.note.trim(),
      amount,
      months: paidIn.size,
      last: last.date,
    });
  }
  return found.sort((a, b) => b.amount - a.amount);
}

/** What was still owed on a Debt at the start of `day`: before it, nothing; repaid or written off by then, that part is gone. */
function owedBefore(d: Debt, day: IsoDate): Grosze {
  if (d.date >= day) return 0;
  if (d.status === 'repaid' && d.repaidOn && d.repaidOn < day) return 0;
  return d.amount - (d.writtenOffOn && d.writtenOffOn < day ? d.writtenOff : 0);
}

/** What each person owed the other at the end of each month, before netting. */
export function debtTimeline(debts: readonly Debt[], months: readonly Month[]): Record<Person, Grosze>[] {
  return months.map((m) => {
    const next = monthRange(m)[1];
    const owes: Record<Person, Grosze> = { her: 0, his: 0 };
    for (const d of debts) owes[d.debtor] += owedBefore(d, next);
    return owes;
  });
}

/**
 * What each person put into the shared Ledger in each month:
 * Shared expenses they paid, settled through the Debts their Splits made. A
 * linked Debt repaid (or written off against another) counts for its debtor
 * and is taken off its creditor; one still open counts for neither yet.
 */
export function sharedContribution(
  txs: readonly Transaction[],
  debts: readonly Debt[],
  months: readonly Month[],
): Record<Person, Grosze>[] {
  const index = new Map(months.map((m, i) => [m, i]));
  const per = months.map(() => ({ her: 0, his: 0 }) as Record<Person, Grosze>);
  const settle = (d: Debt, amount: Grosze, day: IsoDate | null) => {
    const i = day ? index.get(monthOf(day)) : undefined;
    if (i === undefined || amount <= 0) return;
    per[i][d.debtor] += amount;
    per[i][d.creditor] -= amount;
  };
  for (const t of txs) {
    const i = index.get(monthOf(t.date));
    if (i !== undefined && t.shared && t.kind === 'expense') per[i][t.owner] += t.amount;
  }
  for (const d of debts) {
    if (!d.linked) continue;
    settle(d, d.writtenOff, d.writtenOffOn);
    if (d.status === 'repaid') settle(d, d.amount - d.writtenOff, d.repaidOn);
  }
  return per;
}

export interface ProductSpend {
  name: string;
  total: Grosze;
  /** How many purchases. */
  count: number;
}

const productKey = (name: string) => name.trim().toLocaleLowerCase('uk');

/** What went on each product since `from`, biggest first. */
export function topProducts(points: readonly PricePoint[], from: IsoDate): ProductSpend[] {
  const byName = new Map<string, ProductSpend>();
  for (const p of points) {
    if (p.date < from) continue;
    const key = productKey(p.name);
    const s = byName.get(key) ?? { name: p.name.trim(), total: 0, count: 0 };
    byName.set(key, s);
    s.total += p.total;
    s.count++;
  }
  return [...byName.values()].sort((a, b) => b.total - a.total || b.count - a.count);
}

export interface PriceChange {
  name: string;
  unit: ComparableUnit;
  /** Price per unit at the first purchase (averaged over that day) and the latest. */
  first: Grosze;
  last: Grosze;
  /** Whole percent from first to last. */
  change: number;
  firstDate: IsoDate;
  lastDate: IsoDate;
  /** Spent on it altogether: its weight in the index. */
  spent: Grosze;
}

/** Each product and unit bought on at least two days: its price at the first purchase against the latest. */
export function priceChanges(points: readonly PricePoint[]): PriceChange[] {
  const byProduct = new Map<string, PricePoint[]>();
  for (const p of points) {
    const key = `${productKey(p.name)}|${p.unit}`;
    byProduct.set(key, [...(byProduct.get(key) ?? []), p]);
  }
  const changes: PriceChange[] = [];
  for (const list of byProduct.values()) {
    const dates = [...new Set(list.map((p) => p.date))].sort();
    if (dates.length < 2) continue;
    const on = (day: IsoDate) => {
      const same = list.filter((p) => p.date === day);
      return Math.round(same.reduce((a, p) => a + p.price, 0) / same.length);
    };
    const first = on(dates[0]);
    const last = on(dates[dates.length - 1]);
    changes.push({
      name: list[0].name.trim(),
      unit: list[0].unit,
      first,
      last,
      change: first ? Math.round(((last - first) / first) * 100) : 0,
      firstDate: dates[0],
      lastDate: dates[dates.length - 1],
      spent: list.reduce((a, p) => a + p.total, 0),
    });
  }
  return changes.sort((a, b) => b.change - a.change);
}

/**
 * Personal inflation: for each month, how much more the products bought in
 * it cost than at their first purchase, in percent, weighted by what went
 * on each product. Products first bought that month don't count yet; null
 * for a month with none to compare.
 */
export function priceIndex(points: readonly PricePoint[], months: readonly Month[]): (number | null)[] {
  const byProduct = new Map<string, PricePoint[]>();
  for (const p of points) {
    const key = `${productKey(p.name)}|${p.unit}`;
    byProduct.set(key, [...(byProduct.get(key) ?? []), p]);
  }
  const products = [...byProduct.values()].map((list) => {
    const firstDay = list.reduce((a, p) => (p.date < a ? p.date : a), list[0].date);
    const firstOnes = list.filter((p) => p.date === firstDay);
    return {
      list,
      firstMonth: monthOf(firstDay),
      first: firstOnes.reduce((a, p) => a + p.price, 0) / firstOnes.length,
      weight: list.reduce((a, p) => a + p.total, 0),
    };
  });
  return months.map((m) => {
    let sum = 0;
    let weights = 0;
    for (const p of products) {
      if (p.firstMonth >= m || !p.first) continue;
      const inMonth = p.list.filter((x) => monthOf(x.date) === m);
      if (!inMonth.length) continue;
      const price = inMonth.reduce((a, x) => a + x.price, 0) / inMonth.length;
      sum += (price / p.first) * p.weight;
      weights += p.weight;
    }
    return weights ? Math.round((sum / weights - 1) * 1000) / 10 : null;
  });
}

/** The window's days: from its first month's 1st to its last day, or today when that is earlier. */
export function windowDays(months: readonly Month[], today: IsoDate): [IsoDate, IsoDate] {
  const lastMonth = months[months.length - 1];
  const lastDay = `${lastMonth}-${String(daysIn(lastMonth)).padStart(2, '0')}`;
  return [`${months[0]}-01`, today < lastDay ? today : lastDay];
}
