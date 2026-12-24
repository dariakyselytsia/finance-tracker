import { monthOf, type IsoDate, type Month } from './dates';
import type { Grosze } from './money';
import { categoryLedger, type Transaction } from './transactions';
import type { LedgerId, Person } from './types';

/** A bought product: a Receipt line, or a product on a manual Expense. */
export interface SearchLine {
  /** Its document path, unique. */
  key: string;
  name: string;
  total: Grosze;
  date: IsoDate;
  store: string;
  owner: Person;
  shared: boolean;
  categoryId: string;
  /** The Receipt it is on; null for a product on a manual Expense. */
  receiptId: string | null;
  /** The manual Expense it is on; null for a Receipt line. */
  txId: string | null;
}

/** One found Transaction or product. */
export interface SearchHit {
  key: string;
  date: IsoDate;
  amount: Grosze;
  kind: 'expense' | 'income';
  ledger: LedgerId;
  owner: Person;
  categoryId: string;
  /** The product's name, or the Transaction's note; empty for a Transaction with none. */
  title: string;
  store: string;
  /** True when a product was found rather than a whole Transaction. */
  product: boolean;
  /** What opens on a tap: the Receipt, or the Transaction. */
  receiptId: string | null;
  tx: Transaction | null;
}

/** Lower case, without diacritics: "Żywiec" is found by "zywiec". */
export function normalize(s: string): string {
  return s.toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/\p{M}/gu, '');
}

/** A token like "84" or "84,50": it also matches an amount (84,00–84,99 or exactly 84,50). */
function amountTest(token: string): ((g: Grosze) => boolean) | null {
  const m = /^(\d+)(?:[.,](\d{1,2}))?$/.exec(token);
  if (!m) return null;
  const whole = Number(m[1]);
  if (m[2] === undefined) return (g) => Math.floor(g / 100) === whole;
  const exact = whole * 100 + Number(m[2].padEnd(2, '0'));
  return (g) => g === exact;
}

/** Every word of the query must be in the text, or (for a number) be the amount. */
function matcher(query: string): ((text: string, amount: Grosze) => boolean) | null {
  const tokens = normalize(query).split(/\s+/).filter(Boolean);
  if (!tokens.length) return null;
  const tests = tokens.map((t) => ({ t, amount: amountTest(t) }));
  return (text, amount) => {
    const hay = normalize(text);
    return tests.every(({ t, amount: a }) => hay.includes(t) || (a !== null && a(amount)));
  };
}

/**
 * Transactions and products found by note, Store, product name, Category name
 * or amount, newest first. A product is left out when its whole Transaction
 * (or one from its Receipt) is found already, so nothing counts twice.
 */
export function search(
  query: string,
  txs: readonly Transaction[],
  lines: readonly SearchLine[],
  categoryName: (ledger: LedgerId, id: string) => string,
): SearchHit[] {
  const match = matcher(query);
  if (!match) return [];
  const hits: SearchHit[] = [];
  const foundTx = new Set<string>();
  const foundReceipts = new Set<string>();
  const byId = new Map(txs.map((t) => [t.id, t]));

  for (const t of txs) {
    const ledger = categoryLedger(t);
    if (!match(`${t.note} ${categoryName(ledger, t.categoryId)} ${t.tag}`, t.amount)) continue;
    foundTx.add(t.id);
    if (t.receiptId) foundReceipts.add(t.receiptId);
    hits.push({
      key: t.id,
      date: t.date,
      amount: t.amount,
      kind: t.kind,
      ledger,
      owner: t.owner,
      categoryId: t.categoryId,
      title: t.note,
      store: t.receiptId ? t.note : '',
      product: false,
      receiptId: t.receiptId,
      tx: t,
    });
  }

  for (const l of lines) {
    if (l.receiptId ? foundReceipts.has(l.receiptId) : l.txId !== null && foundTx.has(l.txId)) continue;
    const tx = l.txId ? (byId.get(l.txId) ?? null) : null;
    // A product on an Expense that can't be seen isn't shown.
    if (!l.receiptId && !tx) continue;
    const ledger: LedgerId = l.shared ? 'shared' : l.owner;
    const categoryId = tx ? tx.categoryId : l.categoryId;
    if (!match(`${l.name} ${l.store} ${categoryName(ledger, categoryId)}`, l.total)) continue;
    hits.push({
      key: l.key,
      date: l.date,
      amount: l.total,
      kind: 'expense',
      ledger,
      owner: l.owner,
      categoryId,
      title: l.name,
      store: l.store,
      product: true,
      receiptId: l.receiptId,
      tx,
    });
  }

  return hits.sort((a, b) => (a.date === b.date ? a.title.localeCompare(b.title) : a.date < b.date ? 1 : -1));
}

export interface SearchMonth {
  month: Month;
  /** Expenses only; income is shown but not added in. */
  spent: Grosze;
  hits: SearchHit[];
}

export interface SearchSummary {
  spent: Grosze;
  income: Grosze;
  /** How many Expenses and products were found. */
  count: number;
  average: Grosze;
  /** About how many days apart the purchases were; null for fewer than three days. */
  everyDays: number | null;
  /** Mine and shared, when both are there. */
  split: { mine: Grosze; shared: Grosze } | null;
  /** The Store bought at most often, when there were several. */
  topStore: { name: string; count: number } | null;
  months: SearchMonth[];
}

const dayNumber = (d: IsoDate) =>
  Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8))) / 864e5;

/** Totals of what was found: the whole, per month, how often, mine and shared, where. */
export function summarize(hits: readonly SearchHit[]): SearchSummary {
  const spentHits = hits.filter((h) => h.kind === 'expense');
  const spent = spentHits.reduce((a, h) => a + h.amount, 0);
  const income = hits.filter((h) => h.kind === 'income').reduce((a, h) => a + h.amount, 0);
  const shared = spentHits.filter((h) => h.ledger === 'shared').reduce((a, h) => a + h.amount, 0);

  const days = [...new Set(spentHits.map((h) => h.date))].sort();
  const everyDays =
    days.length >= 3 ? Math.round((dayNumber(days[days.length - 1]) - dayNumber(days[0])) / (days.length - 1)) : null;

  const stores = new Map<string, { name: string; count: number }>();
  for (const h of spentHits) {
    const name = h.store.trim();
    if (!name) continue;
    const key = normalize(name);
    const s = stores.get(key) ?? { name, count: 0 };
    s.count++;
    stores.set(key, s);
  }
  const ranked = [...stores.values()].sort((a, b) => b.count - a.count);
  const topStore = ranked.length > 1 && ranked[0].count > 1 ? ranked[0] : null;

  const months: SearchMonth[] = [];
  for (const h of hits) {
    const month = monthOf(h.date);
    let m = months[months.length - 1];
    if (!m || m.month !== month) months.push((m = { month, spent: 0, hits: [] }));
    m.hits.push(h);
    if (h.kind === 'expense') m.spent += h.amount;
  }

  return {
    spent,
    income,
    count: spentHits.length,
    average: spentHits.length ? Math.round(spent / spentHits.length) : 0,
    everyDays,
    split: shared > 0 && shared < spent ? { mine: spent - shared, shared } : null,
    topStore,
    months,
  };
}
