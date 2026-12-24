import { newKey, type BankRow } from './bank';
import { categoriesOf, categoryName, cleanTag, OTHER_ID, type Category, type CategoryKind } from './categories';
import { isIsoDate, type IsoDate } from './dates';
import type { Debt } from './debts';
import type { Deposit } from './deposits';
import { AMOUNT_MAX, type Grosze } from './money';
import type { ComparableUnit, PackUnit, QtyUnit } from './receipts';
import type { ShoppingItem } from './shopping';
import type { Split } from './split';
import { categoryLedger, NOTE_MAX, type Transaction } from './transactions';
import type { LedgerId, Person } from './types';
import type { Cell, Column, Sheet } from './xlsx';

/** A bought product: a Receipt line or a product on a manual Expense. */
export interface ExportProduct {
  date: IsoDate;
  store: string;
  name: string;
  /** As printed on the Receipt; empty for a product on an Expense. */
  rawName: string;
  qty: number;
  qtyUnit: QtyUnit;
  packAmount: number | null;
  packUnit: PackUnit | null;
  total: Grosze;
  comparablePrice: Grosze | null;
  comparableUnit: ComparableUnit | null;
  owner: Person;
  ledger: LedgerId;
  categoryId: string;
  split: Split;
  deposit: boolean;
  receiptId: string | null;
  transactionId: string | null;
}

export interface ExportReceipt {
  id: string;
  owner: Person;
  store: string;
  date: IsoDate;
  total: Grosze;
}

/** Everything the person can see. */
export interface ExportData {
  transactions: Transaction[];
  products: ExportProduct[];
  receipts: ExportReceipt[];
  debts: Debt[];
  deposits: Deposit[];
  shopping: ShoppingItem[];
}

const MARK: Record<Person, string> = { her: '♡', his: '✧' };
const UNIT: Record<string, string> = { pcs: 'шт', kg: 'кг', l: 'л', g: 'г', ml: 'мл' };
const SPLIT: Record<Split, string> = { none: '', half: '50/50', all: 'усе на іншого' };
const KIND: Record<CategoryKind, string> = { expense: 'витрата', income: 'дохід' };
const LEDGER_SHARED = 'спільний';
const LEDGER_OWN = 'особистий';
const YES = 'так';

const zl = (g: Grosze) => g / 100;
const inRange = (date: IsoDate, from: IsoDate | null, to: IsoDate | null) =>
  (!from || date >= from) && (!to || date <= to);

/** The Transactions sheet: its headers are also how an imported file is recognised as ours. */
export const TX_COLUMNS = {
  date: { header: 'Дата', width: 11 },
  kind: { header: 'Тип', width: 9 },
  amount: { header: 'Сума, zł', width: 11, money: true },
  category: { header: 'Категорія', width: 18 },
  ledger: { header: 'Журнал', width: 11 },
  payer: { header: 'Платив', width: 8 },
  split: { header: 'Поділ', width: 13 },
  note: { header: 'Нотатка', width: 30 },
  tag: { header: 'Вид', width: 10 },
  currency: { header: 'Валюта', width: 8 },
  original: { header: 'Сума у валюті', width: 13, money: true },
  rate: { header: 'Курс', width: 9 },
  receipt: { header: 'З Чека', width: 8 },
} satisfies Record<string, Column>;

type TxKey = keyof typeof TX_COLUMNS;
const TX_KEYS = Object.keys(TX_COLUMNS) as TxKey[];

/** The sheets of an export, between `from` and `to` (both included; null for no limit). */
export function exportSheets(
  data: ExportData,
  categories: readonly Category[],
  from: IsoDate | null,
  to: IsoDate | null,
): Sheet[] {
  const nameOf = (ledger: LedgerId, id: string) => categoryName(categories, ledger, id);
  const ledgerLabel = (l: LedgerId) => (l === 'shared' ? LEDGER_SHARED : LEDGER_OWN);

  const txRows = data.transactions
    .filter((t) => inRange(t.date, from, to))
    .map((t) => {
      const v: Record<TxKey, Cell> = {
        date: t.date,
        kind: KIND[t.kind],
        amount: zl(t.amount),
        category: nameOf(categoryLedger(t), t.categoryId),
        ledger: ledgerLabel(categoryLedger(t)),
        payer: MARK[t.owner],
        split: SPLIT[t.split] || null,
        note: t.note || null,
        tag: t.tag || null,
        currency: t.original?.currency ?? null,
        original: t.original ? zl(t.original.amount) : null,
        rate: t.original?.rate ?? null,
        receipt: t.receiptId ? YES : null,
      };
      return TX_KEYS.map((k) => v[k]);
    });

  const products = data.products
    .filter((p) => inRange(p.date, from, to))
    .map((p): Cell[] => [
      p.date,
      p.store || null,
      p.name || null,
      p.rawName || null,
      p.qty,
      UNIT[p.qtyUnit],
      p.packAmount !== null && p.packUnit ? `${p.packAmount} ${UNIT[p.packUnit]}` : null,
      zl(p.total),
      p.comparablePrice !== null ? zl(p.comparablePrice) : null,
      p.comparableUnit ? UNIT[p.comparableUnit] : null,
      p.deposit ? 'кауція' : nameOf(p.ledger, p.categoryId),
      ledgerLabel(p.ledger),
      MARK[p.owner],
      SPLIT[p.split] || null,
      p.receiptId ? 'Чек' : 'Витрата',
    ]);

  const debts = data.debts
    .filter((d) => inRange(d.date, from, to))
    .map((d): Cell[] => [
      d.date,
      MARK[d.debtor],
      MARK[d.creditor],
      zl(d.amount),
      d.writtenOff ? zl(d.writtenOff) : null,
      d.status === 'open' ? 'відкритий' : d.status === 'repaid' ? 'повернено' : 'списано',
      d.repaidOn,
      d.note || null,
      d.linked ? YES : null,
    ]);

  const deposits = data.deposits
    .filter((d) => inRange(d.date, from, to))
    .map((d): Cell[] => [
      d.date,
      d.store || null,
      zl(d.amount),
      ledgerLabel(d.shared ? 'shared' : d.owner),
      MARK[d.owner],
      d.status === 'returned' ? 'повернено' : 'чекає',
      d.returnedBy ? MARK[d.returnedBy] : null,
    ]);

  return [
    { name: 'Транзакції', columns: TX_KEYS.map((k) => TX_COLUMNS[k]), rows: txRows },
    {
      name: 'Продукти',
      columns: [
        { header: 'Дата', width: 11 },
        { header: 'Магазин', width: 14 },
        { header: 'Назва', width: 26 },
        { header: 'У Чеку', width: 24 },
        { header: 'К-сть', width: 7 },
        { header: 'Од.', width: 5 },
        { header: 'Фасовка', width: 9 },
        { header: 'Сума, zł', width: 10, money: true },
        { header: 'Ціна за од.', width: 11, money: true },
        { header: 'За', width: 5 },
        { header: 'Категорія', width: 18 },
        { header: 'Журнал', width: 11 },
        { header: 'Платив', width: 8 },
        { header: 'Поділ', width: 13 },
        { header: 'Звідки', width: 9 },
      ],
      rows: products,
    },
    {
      name: 'Борги',
      columns: [
        { header: 'Дата', width: 11 },
        { header: 'Хто винен', width: 10 },
        { header: 'Кому', width: 8 },
        { header: 'Сума, zł', width: 10, money: true },
        { header: 'Списано, zł', width: 11, money: true },
        { header: 'Стан', width: 11 },
        { header: 'Повернено', width: 11 },
        { header: 'Нотатка', width: 30 },
        { header: 'З витрати', width: 10 },
      ],
      rows: debts,
    },
    {
      name: 'Кауції',
      columns: [
        { header: 'Дата', width: 11 },
        { header: 'Магазин', width: 14 },
        { header: 'Сума, zł', width: 10, money: true },
        { header: 'Журнал', width: 11 },
        { header: 'Платив', width: 8 },
        { header: 'Стан', width: 10 },
        { header: 'Повернув', width: 10 },
      ],
      rows: deposits,
    },
  ];
}

/** The full backup: everything the person can see, from every month, as JSON. */
export function backupJson(data: ExportData, categories: readonly Category[], who: Person, now: Date): string {
  return JSON.stringify(
    {
      app: 'finance-tracker',
      version: 1,
      exportedAt: now.toISOString(),
      who,
      amountsIn: 'grosze',
      categories: categories.map(({ id, ledger, name, kind, archived, isOther }) => ({
        id,
        ledger,
        name,
        kind,
        archived,
        isOther,
      })),
      transactions: data.transactions.map(({ pending: _, ...t }) => t),
      receipts: data.receipts,
      products: data.products,
      debts: data.debts.map(({ pending: _, ...d }) => d),
      deposits: data.deposits,
      shopping: data.shopping.map(({ pending: _, ...s }) => s),
    },
    null,
    2,
  );
}

/** A file's Transactions as rows to review, and how many were left out (paid by the other person). */
export interface ImportedRows {
  rows: BankRow[];
  theirs: number;
}

/** Finds a Category by name (case and spacing aside), else Other. */
function categoryByName(categories: readonly Category[], ledger: LedgerId, kind: CategoryKind, name: string): string {
  const want = name.trim().toLowerCase();
  const found = categoriesOf(categories, ledger, kind).find((c) => !c.archived && c.name.trim().toLowerCase() === want);
  return found?.id ?? OTHER_ID[kind];
}

const number = (s: string) => {
  const n = Number(s.replace(/[\s ]/g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};

/**
 * Rows of the Transactions sheet of an export from this app, whichever
 * columns it still has; null when the table isn't one (no Дата, Тип and
 * Сума columns). Rows the other person paid are left out: they are theirs to
 * import.
 */
export function rowsFromOwnTable(
  table: readonly (readonly string[])[],
  who: Person,
  categories: readonly Category[],
): ImportedRows | null {
  const head = (table[0] ?? []).map((h) => h.trim());
  const col = Object.fromEntries(TX_KEYS.map((k) => [k, head.indexOf(TX_COLUMNS[k].header)])) as Record<TxKey, number>;
  if (col.date < 0 || col.kind < 0 || col.amount < 0) return null;
  const at = (r: readonly string[], k: TxKey) => (col[k] >= 0 ? (r[col[k]] ?? '').trim() : '');

  const rows: BankRow[] = [];
  let theirs = 0;
  for (const r of table.slice(1)) {
    const payer = at(r, 'payer');
    if (payer && payer !== MARK[who]) {
      theirs++;
      continue;
    }
    const kind: CategoryKind = at(r, 'kind') === KIND.income ? 'income' : 'expense';
    const amount = Math.round(Math.abs(number(at(r, 'amount')) ?? 0) * 100);
    const date = at(r, 'date');
    if (!amount || amount > AMOUNT_MAX || !isIsoDate(date)) continue;
    const ledger: LedgerId = kind === 'expense' && at(r, 'ledger') === LEDGER_SHARED ? 'shared' : who;
    const split: Split =
      ledger !== 'shared'
        ? 'none'
        : at(r, 'split') === SPLIT.half
          ? 'half'
          : at(r, 'split') === SPLIT.all
            ? 'all'
            : 'none';
    const currency = at(r, 'currency').toUpperCase();
    const originalZl = number(at(r, 'original'));
    const rate = number(at(r, 'rate'));
    const original =
      /^[A-Z]{3}$/.test(currency) && originalZl && rate && rate > 0
        ? { currency, amount: Math.round(originalZl * 100), rate }
        : null;
    rows.push({
      key: newKey(),
      include: true,
      kind,
      date,
      amount,
      merchant: at(r, 'note').slice(0, NOTE_MAX),
      ledger,
      split,
      categoryId: categoryByName(categories, ledger, kind, at(r, 'category')),
      foreignCurrency: null,
      original,
      tag: kind === 'expense' && ledger !== 'shared' ? cleanTag(at(r, 'tag')) : '',
    });
  }
  return { rows, theirs };
}

/** The Transactions of a backup made by this app, as rows to review; null when the text isn't one. */
export function rowsFromBackup(text: string, who: Person, categories: readonly Category[]): ImportedRows | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  const b = parsed as { app?: unknown; categories?: unknown; transactions?: unknown };
  if (!b || b.app !== 'finance-tracker' || !Array.isArray(b.transactions)) return null;
  // Categories by the backup's ids, so a Category renamed since is still found by its old name.
  const backupNames = new Map<string, string>();
  if (Array.isArray(b.categories))
    for (const c of b.categories as { ledger?: unknown; id?: unknown; name?: unknown }[])
      backupNames.set(`${String(c.ledger)}/${String(c.id)}`, String(c.name ?? ''));

  const rows: BankRow[] = [];
  let theirs = 0;
  for (const raw of b.transactions as Partial<Transaction>[]) {
    if (!raw || typeof raw !== 'object') continue;
    if (raw.owner !== who) {
      theirs++;
      continue;
    }
    const kind: CategoryKind = raw.kind === 'income' ? 'income' : 'expense';
    const amount = Number(raw.amount);
    const date = String(raw.date ?? '');
    if (!Number.isInteger(amount) || amount <= 0 || amount > AMOUNT_MAX || !isIsoDate(date)) continue;
    const ledger: LedgerId = kind === 'expense' && raw.shared === true ? 'shared' : who;
    const id = String(raw.categoryId ?? '');
    const exists = categoriesOf(categories, ledger, kind).some((c) => c.id === id && !c.archived);
    const o = raw.original;
    rows.push({
      key: newKey(),
      include: true,
      kind,
      date,
      amount,
      merchant: String(raw.note ?? '').slice(0, NOTE_MAX),
      ledger,
      split: ledger === 'shared' && (raw.split === 'half' || raw.split === 'all') ? raw.split : 'none',
      categoryId: exists ? id : categoryByName(categories, ledger, kind, backupNames.get(`${ledger}/${id}`) ?? ''),
      foreignCurrency: null,
      original:
        o && typeof o.currency === 'string' && Number(o.amount) > 0 && Number(o.rate) > 0
          ? { currency: o.currency, amount: Number(o.amount), rate: Number(o.rate) }
          : null,
      tag: kind === 'expense' && ledger !== 'shared' ? cleanTag(String(raw.tag ?? '')) : '',
    });
  }
  return { rows, theirs };
}
