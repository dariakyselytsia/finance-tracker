import { categoriesOf, OTHER_ID, type Category } from './categories';
import { isIsoDate, today, type IsoDate } from './dates';
import { AMOUNT_MAX, type Grosze } from './money';
import { fromWhose, whoseOf, type LinkedDebtState, type Split, type Whose } from './split';
import type { LedgerId, Person } from './types';

/** How the quantity on a Receipt line is counted: pieces, or weighed / measured goods. */
export type QtyUnit = 'pcs' | 'kg' | 'l';
export const QTY_UNITS: readonly QtyUnit[] = ['pcs', 'kg', 'l'];

/** Unit of a Pack size, e.g. 500 g or 1 l. */
export type PackUnit = 'g' | 'kg' | 'ml' | 'l' | 'pcs';
export const PACK_UNITS: readonly PackUnit[] = ['g', 'kg', 'ml', 'l', 'pcs'];

/** What a Comparable price is per. */
export type ComparableUnit = 'kg' | 'l' | 'pcs';

export const STORE_MAX = 60;
export const LINE_NAME_MAX = 120;

/** A Receipt line while it is reviewed, before saving. */
export interface ReceiptLineDraft {
  /** Stable React key; not stored. */
  key: string;
  /** Firestore id of a line already saved, or null for a new one. */
  id: string | null;
  rawName: string;
  nameUk: string;
  namePl: string;
  qty: number;
  qtyUnit: QtyUnit;
  /** Pack size of one piece, when qtyUnit is 'pcs' and the pack is known. */
  packAmount: number | null;
  packUnit: PackUnit | null;
  /** Final, after every discount. */
  total: Grosze;
  /** Price of one unit as printed, before discounts; only to check the reading. Not stored. */
  unitPrice: Grosze | null;
  /** Discount on this line as printed; only to check the reading. Not stored. */
  discount: Grosze;
  /** Returnable packaging: becomes a Deposit, not part of an Expense. */
  deposit: boolean;
  /** The person's own Ledger or the shared one. */
  ledger: LedgerId;
  /** How a shared line is divided; always 'none' on a personal line. */
  split: Split;
  /** Empty for a deposit line. */
  categoryId: string;
}

/** How much of a product a line is: quantity and Pack size. */
export type Measure = Pick<ReceiptLineDraft, 'qty' | 'qtyUnit' | 'packAmount' | 'packUnit'>;

export interface ReceiptDraft {
  store: string;
  date: IsoDate;
  /** The final amount paid, Deposits included. */
  total: Grosze;
  lines: ReceiptLineDraft[];
}

/** What the model is asked to return (amounts in złoty, as printed). */
export interface ModelReceipt {
  store?: unknown;
  date?: unknown;
  total?: unknown;
  lines?: unknown;
}

const toGrosze = (zl: unknown): Grosze => {
  const n = typeof zl === 'number' ? zl : Number(String(zl ?? '').replace(',', '.'));
  return Number.isFinite(n) ? Math.min(Math.max(Math.round(n * 100), 0), AMOUNT_MAX) : 0;
};

const text = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');

const positive = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
};

const oneOf = <T extends string>(v: unknown, allowed: readonly T[]): T | null =>
  typeof v === 'string' && (allowed as readonly string[]).includes(v) ? (v as T) : null;

/** A blank line the person adds by hand during review. */
export function emptyLine(ledger: LedgerId): ReceiptLineDraft {
  return {
    key: newLineKey(),
    id: null,
    rawName: '',
    nameUk: '',
    namePl: '',
    qty: 1,
    qtyUnit: 'pcs',
    packAmount: null,
    packUnit: null,
    total: 0,
    unitPrice: null,
    discount: 0,
    deposit: false,
    ledger,
    split: 'none',
    categoryId: OTHER_ID.expense,
  };
}

/** Safety net for when the model doesn't flag a deposit line itself. */
const DEPOSIT_NAME = /kaucj|zwrotn|zastawn|butelk.*zwrot/i;

let keySeq = 0;
export const newLineKey = () => `line-${++keySeq}`;

/**
 * Turns the model's answer into a draft for review. Anything missing or
 * malformed gets a safe default; unknown Categories become Other.
 */
export function draftFromModel(raw: ModelReceipt, ledger: LedgerId, categories: readonly Category[]): ReceiptDraft {
  const allowed = new Set(
    categoriesOf(categories, ledger, 'expense')
      .filter((c) => !c.archived)
      .map((c) => c.id),
  );
  const lines = (Array.isArray(raw.lines) ? raw.lines : []).map((l: Record<string, unknown>): ReceiptLineDraft => {
    const rawName = text(l.rawName, LINE_NAME_MAX);
    const qtyUnit = oneOf(l.qtyUnit, QTY_UNITS) ?? 'pcs';
    const packUnit = qtyUnit === 'pcs' ? oneOf(l.packUnit, PACK_UNITS) : null;
    const packAmount = packUnit ? positive(l.packAmount) : null;
    const deposit = l.isDeposit === true || DEPOSIT_NAME.test(rawName);
    const categoryId = deposit
      ? ''
      : typeof l.categoryId === 'string' && allowed.has(l.categoryId)
        ? l.categoryId
        : OTHER_ID.expense;
    const unitPrice = positive(l.unitPrice);
    return {
      key: newLineKey(),
      id: null,
      rawName,
      nameUk: text(l.nameUk, LINE_NAME_MAX).toLocaleLowerCase('uk') || rawName.toLocaleLowerCase('uk'),
      namePl: text(l.namePl, LINE_NAME_MAX).toLocaleLowerCase('pl') || rawName.toLocaleLowerCase('pl'),
      qty: positive(l.qty) ?? 1,
      qtyUnit,
      packAmount: packUnit ? packAmount : null,
      packUnit: packAmount ? packUnit : null,
      total: toGrosze(l.total),
      unitPrice: unitPrice === null ? null : toGrosze(unitPrice),
      discount: toGrosze(l.discount),
      deposit,
      ledger,
      split: 'none',
      categoryId,
    };
  });
  const date = typeof raw.date === 'string' && isIsoDate(raw.date) ? raw.date : today();
  return { store: text(raw.store, STORE_MAX), date, total: toGrosze(raw.total), lines };
}

/**
 * Price per 1 kg, 1 l or 1 piece, so different Pack sizes compare: 2 × 0,5 l
 * for 5 zł is 5 zł/l. Null when there's nothing to divide by.
 */
export function comparablePrice(
  line: Pick<ReceiptLineDraft, 'qty' | 'qtyUnit' | 'packAmount' | 'packUnit' | 'total'>,
): { price: Grosze; unit: ComparableUnit } | null {
  let amount: number;
  let unit: ComparableUnit;
  if (line.qtyUnit !== 'pcs') {
    amount = line.qty;
    unit = line.qtyUnit;
  } else if (line.packAmount && line.packUnit) {
    const per: Record<PackUnit, [number, ComparableUnit]> = {
      g: [0.001, 'kg'],
      kg: [1, 'kg'],
      ml: [0.001, 'l'],
      l: [1, 'l'],
      pcs: [1, 'pcs'],
    };
    const [factor, u] = per[line.packUnit];
    amount = line.qty * line.packAmount * factor;
    unit = u;
  } else {
    amount = line.qty;
    unit = 'pcs';
  }
  return amount > 0 ? { price: Math.round(line.total / amount), unit } : null;
}

export function linesTotal(lines: readonly Pick<ReceiptLineDraft, 'total'>[]): Grosze {
  return lines.reduce((sum, l) => sum + l.total, 0);
}

export interface ReceiptExpense {
  ledger: LedgerId;
  categoryId: string;
  amount: Grosze;
}

/** One Expense per "Ledger + Category" pair of non-deposit lines; empty pairs are dropped. */
export function receiptExpenses(lines: readonly ReceiptLineDraft[]): ReceiptExpense[] {
  const out = new Map<string, ReceiptExpense>();
  for (const l of lines) {
    if (l.deposit) continue;
    const key = `${l.ledger}/${l.categoryId}`;
    const e = out.get(key) ?? { ledger: l.ledger, categoryId: l.categoryId, amount: 0 };
    e.amount += l.total;
    out.set(key, e);
  }
  return [...out.values()].filter((e) => e.amount > 0);
}

/** How a Receipt's Shared expenses change when its shared lines change Category. */
export interface SharedRegroup {
  update: { id: string; categoryId: string; amount: Grosze }[];
  create: { categoryId: string; amount: Grosze }[];
  remove: string[];
}

/**
 * Keeps a Receipt's Shared expenses one per Category of its shared lines after
 * the other person moves lines between Categories. Expenses are kept where
 * they can be, so their notes stay: one whose Category still has lines gets
 * the new amount, one whose Category emptied takes over a new Category, and
 * only what is left over is created or removed.
 */
export function planSharedRegroup(
  before: readonly ReceiptLineDraft[],
  after: readonly ReceiptLineDraft[],
  expenses: readonly { id: string; ledger: LedgerId; categoryId: string }[],
): SharedRegroup {
  const shared = (lines: readonly ReceiptLineDraft[]) => receiptExpenses(lines.filter((l) => l.ledger === 'shared'));
  const was = new Map(shared(before).map((e) => [e.categoryId, e.amount]));
  const out: SharedRegroup = { update: [], create: [], remove: [] };
  const free = expenses.filter((t) => t.ledger === 'shared');
  const waiting: ReceiptExpense[] = [];
  for (const e of shared(after)) {
    const i = free.findIndex((t) => t.categoryId === e.categoryId);
    if (i < 0) {
      waiting.push(e);
      continue;
    }
    if (was.get(e.categoryId) !== e.amount)
      out.update.push({ id: free[i].id, categoryId: e.categoryId, amount: e.amount });
    free.splice(i, 1);
  }
  for (const e of waiting) {
    const t = free.shift();
    if (t) out.update.push({ id: t.id, categoryId: e.categoryId, amount: e.amount });
    else out.create.push({ categoryId: e.categoryId, amount: e.amount });
  }
  out.remove = free.map((t) => t.id);
  return out;
}

export interface ReceiptDeposit {
  ledger: LedgerId;
  amount: Grosze;
}

/** One Deposit per Ledger from the deposit lines; empty ones are dropped. */
export function receiptDeposits(lines: readonly ReceiptLineDraft[]): ReceiptDeposit[] {
  const out = new Map<LedgerId, Grosze>();
  for (const l of lines) if (l.deposit) out.set(l.ledger, (out.get(l.ledger) ?? 0) + l.total);
  return [...out].filter(([, amount]) => amount > 0).map(([ledger, amount]) => ({ ledger, amount }));
}

/**
 * Whether quantity × unit price − discount disagrees with the line total by
 * more than rounding, which usually means a misread digit.
 */
export function priceLooksWrong(line: Pick<ReceiptLineDraft, 'qty' | 'unitPrice' | 'discount' | 'total'>): boolean {
  if (line.unitPrice === null) return false;
  return Math.abs(Math.round(line.qty * line.unitPrice) - line.discount - line.total) > 2;
}

/** Marks a line as a deposit or back; a line leaving deposits goes to Other. */
export function setDeposit(line: ReceiptLineDraft, deposit: boolean): ReceiptLineDraft {
  return { ...line, deposit, categoryId: deposit ? '' : OTHER_ID.expense };
}

/**
 * Moves a line to the other Ledger. It keeps its Category when that Ledger has
 * an active one with the same id (the defaults do), otherwise it goes to Other.
 */
export function moveLine(line: ReceiptLineDraft, to: LedgerId, categories: readonly Category[]): ReceiptLineDraft {
  const split = to === 'shared' ? line.split : 'none';
  if (line.deposit) return { ...line, ledger: to, split };
  const keeps = categoriesOf(categories, to, 'expense').some((c) => c.id === line.categoryId && !c.archived);
  return { ...line, ledger: to, split, categoryId: keeps ? line.categoryId : OTHER_ID.expense };
}

/**
 * Every line set to one "Whose" at once (by `who`, the person scanning),
 * lines changed by hand too. A Deposit isn't split: it only follows to the
 * Ledger, so 50/50 or "на нього" makes it shared.
 */
export function setAllWhose(
  lines: readonly ReceiptLineDraft[],
  whose: Whose,
  who: Person,
  categories: readonly Category[],
): ReceiptLineDraft[] {
  const { shared, split } = fromWhose(whose);
  return lines.map((l) => ({ ...moveLine(l, shared ? 'shared' : who, categories), split: l.deposit ? 'none' : split }));
}

/** The one "Whose" all lines but Deposits share; null when they differ or there are none. */
export function commonWhose(lines: readonly ReceiptLineDraft[]): Whose | null {
  const all = new Set(lines.filter((l) => !l.deposit).map((l) => whoseOf(l.ledger === 'shared', l.split)));
  return all.size === 1 ? [...all][0] : null;
}

/** The other Ledger a line can go to, for the person scanning. */
export function otherLedger(ledger: LedgerId, who: Person): LedgerId {
  return ledger === 'shared' ? who : 'shared';
}

/** What a saved Receipt already has, as far as re-saving it is concerned. */
export interface SavedReceipt {
  id: string;
  store: string;
  lineIds: string[];
  transactions: { id: string; ledger: LedgerId; categoryId: string; note: string }[];
  deposits: { id: string; ledger: LedgerId; amount: Grosze }[];
  /** The Receipt's linked Debt: null if none, undefined if it couldn't be read. */
  debt: LinkedDebtState | null | undefined;
}

export interface ReceiptPlan {
  lineIdsToDelete: string[];
  transactionIdsToDelete: string[];
  transactionsToCreate: (ReceiptExpense & { note: string })[];
  depositIdsToDelete: string[];
  depositsToCreate: ReceiptDeposit[];
}

/**
 * What to write when a Receipt is saved, new or edited. Expenses from a
 * Receipt only take note edits directly, so they are re-created; a note the
 * person changed carries over to the Expense with the same Ledger and Category.
 * A Deposit whose Ledger and amount stay the same is kept, so it stays returned.
 */
export function planReceiptSave(draft: ReceiptDraft, saved: SavedReceipt | null): ReceiptPlan {
  const store = draft.store.trim();
  const keptLines = new Set(draft.lines.map((l) => l.id).filter((id): id is string => id !== null));
  const oldNote = (e: ReceiptExpense) =>
    saved?.transactions.find((t) => t.ledger === e.ledger && t.categoryId === e.categoryId)?.note;

  const transactionsToCreate = receiptExpenses(draft.lines).map((e) => {
    const note = oldNote(e);
    // A note that was just the old Store name follows the Store.
    return { ...e, note: note === undefined || note === saved?.store ? store : note };
  });

  const depositsToCreate: ReceiptDeposit[] = [];
  const keptDeposits = new Set<string>();
  for (const d of receiptDeposits(draft.lines)) {
    const same = saved?.deposits.find((s) => s.ledger === d.ledger && s.amount === d.amount && !keptDeposits.has(s.id));
    if (same) keptDeposits.add(same.id);
    else depositsToCreate.push(d);
  }

  return {
    lineIdsToDelete: (saved?.lineIds ?? []).filter((id) => !keptLines.has(id)),
    transactionIdsToDelete: (saved?.transactions ?? []).map((t) => t.id),
    transactionsToCreate,
    depositIdsToDelete: (saved?.deposits ?? []).filter((d) => !keptDeposits.has(d.id)).map((d) => d.id),
    depositsToCreate,
  };
}

/**
 * Lines of the same product, Pack size, Ledger and Split shown as one: two
 * "пиво 2 × 0,4 л" lines become "пиво 4 × 0,4 л" with the totals added.
 */
export function groupSameProducts(lines: readonly ReceiptLineDraft[]): ReceiptLineDraft[] {
  const out = new Map<string, ReceiptLineDraft>();
  for (const l of lines) {
    const name = (l.nameUk || l.rawName).toLocaleLowerCase('uk');
    const key = [name, l.qtyUnit, l.packAmount ?? '', l.packUnit ?? '', l.ledger, l.split, l.deposit].join('|');
    const seen = out.get(key);
    if (seen) out.set(key, { ...seen, qty: Math.round((seen.qty + l.qty) * 1000) / 1000, total: seen.total + l.total });
    else out.set(key, l);
  }
  return [...out.values()];
}
