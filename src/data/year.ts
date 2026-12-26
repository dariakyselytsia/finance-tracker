import { addMonths, monthOf, type IsoDate, type Month } from './dates';
import type { Debt } from './debts';
import type { Grosze } from './money';
import { nameKey, type PricePoint } from './prices';
import type { ComparableUnit } from './receipts';
import { daysIn, priceChanges, recurringPayments } from './stats';
import { categoryLedger, type Transaction } from './transactions';
import type { LedgerId, Person } from './types';

/** «Рік у грошах»: everything its slides show, worked out from a year's Transactions, Debts and prices. */

export interface YearPart {
  name: string;
  amount: Grosze;
  /** Whole percent of the year's expenses. */
  share: number;
}

export interface YearMonth {
  month: Month;
  /** Null before the history starts and after today. */
  spent: Grosze | null;
}

export interface YearProduct {
  name: string;
  /** On how many days it was bought. */
  times: number;
  spent: Grosze;
}

export interface YearPrice {
  name: string;
  unit: ComparableUnit;
  first: Grosze;
  last: Grosze;
  change: number;
}

export type CharacterId = 'keeper' | 'quiet' | 'loyal' | 'weekend' | 'devoted' | 'collector' | 'balance';

export interface YearFacts {
  ledger: LedgerId;
  year: number;
  /** The first and last day counted: from the first Transaction, up to today in a year still going. */
  from: IsoDate;
  to: IsoDate;
  days: number;
  spent: Grosze;
  /** Net of taxes; null for the shared Ledger. */
  income: Grosze | null;
  count: number;
  perDay: Grosze;
  /** What each day cost, from `from` to `to`. */
  daily: Grosze[];
  /** Largest first, Categories of one name together. */
  categories: YearPart[];
  months: YearMonth[];
  /** Among whole months; null with fewer than two. */
  dearest: YearMonth | null;
  cheapest: YearMonth | null;
  topDay: { date: IsoDate; amount: Grosze; items: { name: string; amount: Grosze }[] } | null;
  biggest: { name: string; category: string; date: IsoDate; amount: Grosze } | null;
  /** Days without a single Expense: how many, and the longest run of them. */
  quiet: { days: number; run: number; from: IsoDate; to: IsoDate } | null;
  stores: { name: string; visits: number; amount: Grosze }[];
  products: YearProduct[];
  dearer: YearPrice[];
  cheaper: YearPrice | null;
  recurring: { name: string; amount: Grosze; months: number; total: Grosze }[];
  /** Monday first; an average day's spending. */
  weekdays: Grosze[];
  /** Shared expenses each person paid, and what was repaid between them. */
  two: { her: Grosze; his: Grosze; count: number; repaid: Grosze; repaidCount: number } | null;
  character: CharacterId;
}

const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

function nextDay(d: IsoDate): IsoDate {
  return new Date(Date.parse(`${d}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
}
const between = (a: IsoDate, b: IsoDate) =>
  Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000) + 1;

/** The longest run of days with no Expense between two days, and how many such days there were. */
function quietDays(spentOn: ReadonlySet<IsoDate>, from: IsoDate, to: IsoDate): YearFacts['quiet'] {
  let days = 0;
  let run = 0;
  let start = from;
  let best = { run: 0, from, to: from };
  for (let d = from; d <= to; d = nextDay(d)) {
    if (spentOn.has(d)) {
      run = 0;
      continue;
    }
    if (run === 0) start = d;
    days++;
    run++;
    if (run > best.run) best = { run, from: start, to: d };
  }
  return best.run > 0 ? { days, ...best } : null;
}

/** What the year says about the person (or the two), from its most telling number. */
function characterOf(f: Omit<YearFacts, 'character'>): CharacterId {
  const kept = f.income ? (f.income - f.spent) / f.income : 0;
  const week = f.weekdays.reduce((a, b) => a + b, 0);
  const signs: [CharacterId, number][] = [
    ['keeper', kept / 0.35],
    ['quiet', (f.quiet?.days ?? 0) / f.days / 0.45],
    ['loyal', (f.categories[0]?.share ?? 0) / 45],
    ['weekend', week ? (f.weekdays[5] + f.weekdays[6]) / week / 0.5 : 0],
    ['devoted', f.stores.length && f.spent ? f.stores[0].amount / f.spent / 0.35 : 0],
    ['collector', f.count / f.days / 2.5],
  ];
  const [id, strength] = signs.reduce((a, b) => (b[1] > a[1] ? b : a));
  return strength >= 1 ? id : 'balance';
}

/**
 * The facts of `year` in a Ledger. `txs` are the Ledger's (Deductions left
 * out), `shared` the shared Ledger's, for what the two paid; `income` is net.
 * Null when the year has no Expenses.
 */
export function yearFacts(
  ledger: LedgerId,
  year: number,
  today: IsoDate,
  income: Grosze | null,
  txs: readonly Transaction[],
  shared: readonly Transaction[],
  debts: readonly Debt[],
  points: readonly PricePoint[],
  nameOf: (ledger: LedgerId, id: string) => string,
): YearFacts | null {
  const inYear = (d: IsoDate) => d.startsWith(`${year}-`) && d <= today;
  const list = txs.filter((t) => t.kind === 'expense' && inYear(t.date));
  if (!list.length) return null;
  const from = list.reduce((a, t) => (t.date < a ? t.date : a), list[0].date);
  const to = today < `${year}-12-31` ? today : `${year}-12-31`;
  const days = between(from, to);
  const spent = list.reduce((a, t) => a + t.amount, 0);
  const daily = Array(days).fill(0) as Grosze[];
  for (const t of list) daily[between(from, t.date) - 1] += t.amount;
  const label = (t: Transaction) => nameOf(categoryLedger(t), t.categoryId);
  const titled = (t: Transaction) => t.note.trim() || label(t);

  const sums = <K>(keyOf: (t: Transaction) => K) => {
    const m = new Map<K, Grosze>();
    for (const t of list) m.set(keyOf(t), (m.get(keyOf(t)) ?? 0) + t.amount);
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  };
  const categories = sums(label).map(([name, amount]) => ({ name, amount, share: pct(amount, spent) }));

  const monthSums = new Map(sums((t) => monthOf(t.date)));
  const months: YearMonth[] = Array.from({ length: 12 }, (_, i) => addMonths(`${year}-01`, i)).map((month) => ({
    month,
    spent: month < monthOf(from) || month > monthOf(to) ? null : (monthSums.get(month) ?? 0),
  }));
  // A month begun late or still going would win "the cheapest" for nothing.
  const whole = months.filter(
    (m) =>
      m.spent !== null &&
      (m.month > monthOf(from) || from.endsWith('-01')) &&
      (m.month < monthOf(to) || Number(to.slice(8)) === daysIn(m.month)),
  );
  const byMonth = [...whole].sort((a, b) => b.spent! - a.spent!);

  const topDate = sums((t) => t.date)[0];
  const biggest = [...list].sort((a, b) => b.amount - a.amount)[0];

  const stores = new Map<string, { name: string; receipts: Set<string>; amount: Grosze }>();
  for (const t of list) {
    if (!t.receiptId || !t.note.trim()) continue;
    const s = stores.get(nameKey(t.note)) ?? { name: t.note.trim(), receipts: new Set<string>(), amount: 0 };
    s.receipts.add(t.receiptId);
    s.amount += t.amount;
    stores.set(nameKey(t.note), s);
  }

  const mine = points.filter((p) => !p.theirs && inYear(p.date));
  const products = new Map<string, { name: string; days: Set<IsoDate>; spent: Grosze }>();
  for (const p of mine) {
    const x = products.get(nameKey(p.name)) ?? { name: p.name.trim(), days: new Set<IsoDate>(), spent: 0 };
    x.days.add(p.date);
    x.spent += p.total;
    products.set(nameKey(p.name), x);
  }
  const changes = priceChanges(mine).map(({ name, unit, first, last, change }) => ({
    name,
    unit,
    first,
    last,
    change,
  }));

  const window = months.filter((m) => m.spent !== null).map((m) => m.month);
  const recurring = recurringPayments(list, window).map((r) => ({
    name: r.note || nameOf(r.ledger, r.categoryId),
    amount: r.amount,
    months: r.months,
    total: r.amount * r.months,
  }));

  // An average Monday, Tuesday…: a year holds 52 or 53 of each, a short one far from it.
  const weekdayOf = (d: IsoDate) => (new Date(`${d}T12:00:00Z`).getUTCDay() + 6) % 7;
  const held = Array(7).fill(0) as number[];
  for (let d = from; d <= to; d = nextDay(d)) held[weekdayOf(d)]++;
  const spentOnDay = Array(7).fill(0) as Grosze[];
  for (const t of list) spentOnDay[weekdayOf(t.date)] += t.amount;

  const together = shared.filter((t) => t.kind === 'expense' && t.shared && inYear(t.date));
  const paid = (who: Person) => together.filter((t) => t.owner === who).reduce((a, t) => a + t.amount, 0);
  const repaid = debts.filter((d) => d.status === 'repaid' && d.repaidOn && inYear(d.repaidOn));

  const facts: Omit<YearFacts, 'character'> = {
    ledger,
    year,
    from,
    to,
    days,
    spent,
    income: ledger === 'shared' ? null : income,
    count: list.length,
    perDay: Math.round(spent / days),
    daily,
    categories,
    months,
    dearest: byMonth.length > 1 ? byMonth[0] : null,
    cheapest: byMonth.length > 1 ? byMonth[byMonth.length - 1] : null,
    topDay: topDate && {
      date: topDate[0],
      amount: topDate[1],
      items: list
        .filter((t) => t.date === topDate[0])
        .sort((a, b) => b.amount - a.amount)
        .map((t) => ({ name: titled(t), amount: t.amount })),
    },
    biggest: { name: titled(biggest), category: label(biggest), date: biggest.date, amount: biggest.amount },
    quiet: quietDays(new Set(list.map((t) => t.date)), from, to),
    stores: [...stores.values()]
      .map((s) => ({ name: s.name, visits: s.receipts.size, amount: s.amount }))
      .sort((a, b) => b.visits - a.visits || b.amount - a.amount),
    products: [...products.values()]
      .map((p) => ({ name: p.name, times: p.days.size, spent: p.spent }))
      .sort((a, b) => b.times - a.times || b.spent - a.spent),
    dearer: changes.filter((c) => c.change >= 3).slice(0, 3),
    cheaper: changes.filter((c) => c.change <= -3).at(-1) ?? null,
    recurring,
    weekdays: spentOnDay.map((s, i) => (held[i] ? Math.round(s / held[i]) : 0)),
    two: together.length
      ? {
          her: paid('her'),
          his: paid('his'),
          count: together.length,
          repaid: repaid.reduce((a, d) => a + d.amount - d.writtenOff, 0),
          repaidCount: repaid.length,
        }
      : null,
  };
  return { ...facts, character: characterOf(facts) };
}

export const SLIDES = [
  'cover',
  'numbers',
  'guess',
  'categories',
  'months',
  'topDay',
  'biggest',
  'weekdays',
  'quiet',
  'store',
  'product',
  'prices',
  'recurring',
  'two',
  'finale',
] as const;
export type SlideId = (typeof SLIDES)[number];

/** The slides a year has enough for, in order. */
export function slidesOf(f: YearFacts): SlideId[] {
  const has: Record<SlideId, boolean> = {
    cover: true,
    numbers: true,
    guess: f.categories.length >= 3,
    categories: f.categories.length >= 2,
    months: f.months.filter((m) => m.spent).length >= 2,
    topDay: f.topDay !== null,
    biggest: f.biggest !== null,
    weekdays: f.days >= 14,
    quiet: (f.quiet?.run ?? 0) >= 2,
    store: (f.stores[0]?.visits ?? 0) >= 2,
    product: (f.products[0]?.times ?? 0) >= 2,
    prices: f.dearer.length > 0,
    recurring: f.recurring.length > 0,
    two: f.two !== null,
    finale: true,
  };
  return SLIDES.filter((s) => has[s]);
}
