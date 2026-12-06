import { categoriesOf, OTHER_ID, type Category } from './categories';
import { isIsoDate, today, type IsoDate } from './dates';
import { AMOUNT_MAX, type Grosze } from './money';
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
  /** The person's own Ledger or the shared one. */
  ledger: LedgerId;
  categoryId: string;
}

export interface ReceiptDraft {
  store: string;
  date: IsoDate;
  /** "SUMA PLN" as printed. */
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

let keySeq = 0;
export const newLineKey = () => `line-${++keySeq}`;

/**
 * Turns the model's answer into a draft for review. Anything missing or
 * malformed gets a safe default; unknown Categories become Other.
 */
export function draftFromModel(raw: ModelReceipt, ledger: LedgerId, categories: readonly Category[]): ReceiptDraft {
  const allowed = new Set(categoriesOf(categories, ledger, 'expense').filter((c) => !c.archived).map((c) => c.id));
  const lines = (Array.isArray(raw.lines) ? raw.lines : []).map((l: Record<string, unknown>): ReceiptLineDraft => {
    const rawName = text(l.rawName, LINE_NAME_MAX);
    const qtyUnit = oneOf(l.qtyUnit, QTY_UNITS) ?? 'pcs';
    const packUnit = qtyUnit === 'pcs' ? oneOf(l.packUnit, PACK_UNITS) : null;
    const packAmount = packUnit ? positive(l.packAmount) : null;
    const categoryId = typeof l.categoryId === 'string' && allowed.has(l.categoryId) ? l.categoryId : OTHER_ID.expense;
    return {
      key: newLineKey(),
      rawName,
      nameUk: text(l.nameUk, LINE_NAME_MAX).toLocaleLowerCase('uk') || rawName.toLocaleLowerCase('uk'),
      namePl: text(l.namePl, LINE_NAME_MAX).toLocaleLowerCase('pl') || rawName.toLocaleLowerCase('pl'),
      qty: positive(l.qty) ?? 1,
      qtyUnit,
      packAmount: packUnit ? packAmount : null,
      packUnit: packAmount ? packUnit : null,
      total: toGrosze(l.total),
      ledger,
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

/** One Expense per "Ledger + Category" pair; empty pairs are dropped. */
export function receiptExpenses(lines: readonly ReceiptLineDraft[]): ReceiptExpense[] {
  const out = new Map<string, ReceiptExpense>();
  for (const l of lines) {
    const key = `${l.ledger}/${l.categoryId}`;
    const e = out.get(key) ?? { ledger: l.ledger, categoryId: l.categoryId, amount: 0 };
    e.amount += l.total;
    out.set(key, e);
  }
  return [...out.values()].filter((e) => e.amount > 0);
}

/**
 * Moves a line to the other Ledger. It keeps its Category when that Ledger has
 * an active one with the same id (the defaults do), otherwise it goes to Other.
 */
export function moveLine(
  line: ReceiptLineDraft,
  to: LedgerId,
  categories: readonly Category[],
): ReceiptLineDraft {
  const keeps = categoriesOf(categories, to, 'expense').some((c) => c.id === line.categoryId && !c.archived);
  return { ...line, ledger: to, categoryId: keeps ? line.categoryId : OTHER_ID.expense };
}

/** The other Ledger a line can go to, for the person scanning. */
export function otherLedger(ledger: LedgerId, who: Person): LedgerId {
  return ledger === 'shared' ? who : 'shared';
}
