import { addMonths, monthLabel, monthOf, type IsoDate, type Month } from './dates';
import type { Grosze } from './money';
import { categoryTrends, monthSummaries, USUAL_MONTHS } from './overview';
import { nameKey, type PricePoint } from './prices';
import type { ComparableUnit } from './receipts';
import { dailyExpenses } from './stats';
import { categoryLedger, type Transaction } from './transactions';
import type { Debt } from './debts';
import type { LedgerId, Person } from './types';

/** «Підсумки місяця»: the numbers the app works out, and what Gemini picks from them and words. */

export interface StoryCategory {
  /** "ledger/categoryId". */
  key: string;
  name: string;
  amount: Grosze;
  /** Average of up to USUAL_MONTHS months before; null when there are none. */
  usual: Grosze | null;
}

export interface StoryExpense {
  id: string;
  date: IsoDate;
  /** The note, or the Category's name when there is none. */
  name: string;
  category: string;
  amount: Grosze;
  /** An average single Expense in its Category over the months before; null when there were none. */
  usualOne: Grosze | null;
}

export interface StoryStore {
  name: string;
  visits: number;
  amount: Grosze;
}

export interface StoryPrice {
  name: string;
  unit: ComparableUnit;
  /** Per unit, at the last purchase before the month. */
  before: Grosze;
  /** Per unit, in the month. */
  now: Grosze;
  change: number;
}

/** Everything a month's story may say, all worked out by the app. Saved with the story, so it stays as written. */
export interface StoryFacts {
  ledger: LedgerId;
  month: Month;
  spent: Grosze;
  usualSpent: Grosze | null;
  /** How many months make the usual one. */
  usualMonths: number;
  /** A personal Ledger's income (net); null for the shared one. */
  income: Grosze | null;
  count: number;
  /** The shared Ledger: what each person paid. */
  paid: Record<Person, Grosze> | null;
  categories: StoryCategory[];
  expenses: StoryExpense[];
  /** Spent per weekday, Monday first. */
  weekdays: Grosze[];
  /** Spent per week: days 1–7, 8–14, 15–21, 22–28, 29 to the end. */
  weeks: Grosze[];
  stores: StoryStore[];
  prices: StoryPrice[];
}

export const CARD_KINDS = ['category', 'expense', 'pattern', 'price', 'tip'] as const;
export type CardKind = (typeof CARD_KINDS)[number];

export interface StoryCard {
  kind: CardKind;
  title: string;
  text: string;
  /**
   * What the card is about, for its picture: Category keys (category, tip),
   * Expense ids (expense), "weekdays", "weeks" or "store:<name>" (pattern),
   * product names (price).
   */
  refs: string[];
}

export interface Story {
  /** "місяць кав і подарунків". */
  title: string;
  summary: string;
  cards: StoryCard[];
}

const TOP_CATEGORIES = 10;
const TOP_EXPENSES = 5;
const TOP_STORES = 5;
const TOP_PRICES = 6;
/** Price changes smaller than this aren't worth a word. */
const PRICE_CHANGE_MIN = 5;

/**
 * The facts of `month` in a Ledger, from the Transactions of the months up to
 * it (Deductions already left out), its Debts and the price points.
 */
export function storyFacts(
  ledger: LedgerId,
  month: Month,
  txs: readonly Transaction[],
  debts: readonly Debt[],
  points: readonly PricePoint[],
  nameOf: (ledger: LedgerId, id: string) => string,
): StoryFacts {
  const before = Array.from({ length: USUAL_MONTHS }, (_, i) => addMonths(month, i - USUAL_MONTHS));
  const first = txs.reduce<Month | null>((a, t) => (a === null || monthOf(t.date) < a ? monthOf(t.date) : a), null);
  const past = before.filter((m) => first !== null && m >= first);
  const months = [...past, month];
  const summaries = monthSummaries(months, txs, debts, ledger);
  const s = summaries[summaries.length - 1];
  const inMonth = txs.filter((t) => t.kind === 'expense' && monthOf(t.date) === month);
  const pastTxs = txs.filter((t) => t.kind === 'expense' && past.includes(monthOf(t.date)));
  const label = (l: LedgerId, id: string) =>
    ledger !== 'shared' && l === 'shared' ? `${nameOf(l, id)} (спільне)` : nameOf(l, id);

  const trends = categoryTrends(months, txs, summaries).filter((t) => t.ledger !== null);
  const i = months.length - 1;
  const categories = trends
    .map((t) => ({
      key: t.key,
      name: label(t.ledger!, t.categoryId!),
      amount: t.perMonth[i],
      usual: past.length ? Math.round(t.perMonth.slice(0, i).reduce((a, b) => a + b, 0) / past.length) : null,
    }))
    .filter((c) => c.amount > 0 || (c.usual ?? 0) > 0)
    .sort((a, b) => Math.max(b.amount, b.usual ?? 0) - Math.max(a.amount, a.usual ?? 0))
    .slice(0, TOP_CATEGORIES);

  const usualOne = (t: Transaction) => {
    const same = pastTxs.filter((p) => categoryLedger(p) === categoryLedger(t) && p.categoryId === t.categoryId);
    return same.length ? Math.round(same.reduce((a, p) => a + p.amount, 0) / same.length) : null;
  };
  const expenses = [...inMonth]
    .sort((a, b) => b.amount - a.amount)
    .slice(0, TOP_EXPENSES)
    .map((t) => {
      const category = label(categoryLedger(t), t.categoryId);
      return { id: t.id, date: t.date, name: t.note || category, category, amount: t.amount, usualOne: usualOne(t) };
    });

  const days = dailyExpenses(txs, month);
  const weekdays: Grosze[] = Array(7).fill(0);
  const weeks: Grosze[] = Array(5).fill(0);
  const [y, m] = month.split('-').map(Number);
  days.forEach((amount, d) => {
    weekdays[(new Date(y, m - 1, d + 1).getDay() + 6) % 7] += amount;
    weeks[Math.min(4, Math.floor(d / 7))] += amount;
  });

  const stores = new Map<string, StoryStore & { receipts: Set<string> }>();
  for (const t of inMonth) {
    if (!t.receiptId || !t.note.trim()) continue;
    const key = t.note.trim().toLowerCase();
    const store = stores.get(key) ?? { name: t.note.trim(), visits: 0, amount: 0, receipts: new Set<string>() };
    store.receipts.add(t.receiptId);
    store.visits = store.receipts.size;
    store.amount += t.amount;
    stores.set(key, store);
  }

  const usualSpent = past.length
    ? Math.round(summaries.slice(0, i).reduce((a, x) => a + x.expenses, 0) / past.length)
    : null;

  return {
    ledger,
    month,
    spent: s.expenses,
    usualSpent,
    usualMonths: past.length,
    income: ledger === 'shared' ? null : s.income,
    count: inMonth.length,
    paid: ledger === 'shared' ? s.paid : null,
    categories,
    expenses,
    weekdays,
    weeks,
    stores: [...stores.values()]
      .sort((a, b) => b.amount - a.amount)
      .slice(0, TOP_STORES)
      .map(({ receipts: _, ...st }) => st),
    prices: monthPriceChanges(points, month),
  };
}

/** Products bought in `month` against their last price before it, the biggest changes first. */
export function monthPriceChanges(points: readonly PricePoint[], month: Month): StoryPrice[] {
  const byProduct = new Map<string, PricePoint[]>();
  for (const p of points) {
    const key = `${nameKey(p.name)}|${p.unit}`;
    byProduct.set(key, [...(byProduct.get(key) ?? []), p]);
  }
  const average = (list: PricePoint[]) => Math.round(list.reduce((a, p) => a + p.price, 0) / list.length);
  const out: StoryPrice[] = [];
  for (const list of byProduct.values()) {
    const now = list.filter((p) => monthOf(p.date) === month);
    const earlier = list.filter((p) => monthOf(p.date) < month);
    if (!now.length || !earlier.length) continue;
    const lastDay = earlier.reduce((a, p) => (p.date > a ? p.date : a), earlier[0].date);
    const before = average(earlier.filter((p) => p.date === lastDay));
    const after = average(now);
    if (!before) continue;
    const change = Math.round(((after - before) / before) * 100);
    if (Math.abs(change) < PRICE_CHANGE_MIN) continue;
    out.push({ name: now[0].name.trim(), unit: list[0].unit, before, now: after, change });
  }
  return out.sort((a, b) => Math.abs(b.change) - Math.abs(a.change)).slice(0, TOP_PRICES);
}

/** True when a month has too little to tell a story about. */
export function tooQuiet(f: StoryFacts): boolean {
  return f.count < 3;
}

const zl = (g: Grosze) => Math.round(g) / 100;
const WEEKDAYS = ['понеділок', 'вівторок', 'середа', 'четвер', "п'ятниця", 'субота', 'неділя'];

/** The facts as the model reads them: złoty, names, and the refs it may use. */
export function factsForModel(f: StoryFacts): string {
  const data = {
    month: monthLabel(f.month),
    ledger: f.ledger === 'shared' ? 'спільний Журнал пари' : 'особистий Журнал',
    spent: zl(f.spent),
    usualSpent: f.usualSpent === null ? null : zl(f.usualSpent),
    usualIsAverageOfMonths: f.usualMonths,
    income: f.income === null ? undefined : zl(f.income),
    expensesCount: f.count,
    paidBy: f.paid ? { she: zl(f.paid.her), he: zl(f.paid.his) } : undefined,
    categories: f.categories.map((c) => ({
      ref: c.key,
      name: c.name,
      spent: zl(c.amount),
      usual: c.usual === null ? null : zl(c.usual),
    })),
    biggestExpenses: f.expenses.map((e) => ({
      ref: e.id,
      date: e.date,
      name: e.name,
      category: e.category,
      amount: zl(e.amount),
      usualSingleExpenseInCategory: e.usualOne === null ? null : zl(e.usualOne),
    })),
    byWeekday: Object.fromEntries(WEEKDAYS.map((d, i) => [d, zl(f.weekdays[i])])),
    byWeek: {
      '1–7': zl(f.weeks[0]),
      '8–14': zl(f.weeks[1]),
      '15–21': zl(f.weeks[2]),
      '22–28': zl(f.weeks[3]),
      '29+': zl(f.weeks[4]),
    },
    stores: f.stores.map((s) => ({ ref: `store:${s.name}`, name: s.name, receipts: s.visits, spent: zl(s.amount) })),
    priceChanges: f.prices.map((p) => ({
      ref: p.name,
      product: p.name,
      perUnit: p.unit,
      before: zl(p.before),
      now: zl(p.now),
      changePercent: p.change,
    })),
  };
  return JSON.stringify(data, null, 1);
}

const text = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');

/**
 * Keeps what the model said only where it points at real facts: a card whose
 * refs are all unknown is dropped (a tip may have none). Null when nothing usable came back.
 */
export function cleanStory(raw: unknown, f: StoryFacts): Story | null {
  const r = (raw ?? {}) as { title?: unknown; summary?: unknown; cards?: unknown };
  const title = text(r.title, 80);
  const summary = text(r.summary, 600);
  if (!title || !summary) return null;
  const known: Record<CardKind, Set<string>> = {
    category: new Set(f.categories.map((c) => c.key)),
    tip: new Set(f.categories.map((c) => c.key)),
    expense: new Set(f.expenses.map((e) => e.id)),
    pattern: new Set(['weekdays', 'weeks', ...f.stores.map((s) => `store:${s.name}`)]),
    price: new Set(f.prices.map((p) => p.name)),
  };
  const cards: StoryCard[] = [];
  for (const c of Array.isArray(r.cards) ? (r.cards as Record<string, unknown>[]) : []) {
    if (!c || !(CARD_KINDS as readonly unknown[]).includes(c.kind)) continue;
    const kind = c.kind as CardKind;
    const refs = (Array.isArray(c.refs) ? c.refs : []).filter(
      (x): x is string => typeof x === 'string' && known[kind].has(x),
    );
    const card = { kind, title: text(c.title, 80), text: text(c.text, 400), refs: [...new Set(refs)].slice(0, 3) };
    if (!card.title || !card.text || (kind !== 'tip' && card.refs.length === 0)) continue;
    cards.push(card);
  }
  return { title, summary, cards: cards.slice(0, 6) };
}
