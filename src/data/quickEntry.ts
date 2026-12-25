import { newKey, type BankRow } from './bank';
import { categoriesOf, cleanTag, OTHER_ID, type Category, type CategoryKind } from './categories';
import { ORIGINAL_MAX } from './currency';
import { isIsoDate, today, type IsoDate } from './dates';
import { AMOUNT_MAX, type Grosze } from './money';
import { fromWhose, WHOSE, type Whose } from './split';
import { NOTE_MAX } from './transactions';
import type { LedgerId, Person } from './types';

/** «Швидкий запис»: "продукти 84 Biedronka навпіл", typed or said, read by Gemini into a filled-in form. */

export const QUICK_TEXT_MAX = 500;

/** One Expense or income as it was written or said. */
export interface QuickItem {
  kind: CategoryKind;
  /** In `currency`'s minor units; null when no amount was given. */
  amount: number | null;
  currency: string;
  note: string;
  whose: Whose;
  /** Empty when no Category clearly fits: the person picks. */
  categoryId: string;
  date: IsoDate;
  /** Only in a Deduction Category (taxes). */
  tag: string;
}

export interface QuickAnswer {
  /** What was typed or heard, as text. */
  heard: string;
  items: QuickItem[];
}

/** What holds when the text doesn't say. */
export interface QuickDefaults {
  who: Person;
  whose: Whose;
  currency: string;
}

const text = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');

/** The Ledger an item goes to: income is only ever personal. */
export function quickLedger(kind: CategoryKind, whose: Whose, who: Person): LedgerId {
  return kind === 'expense' && whose !== 'mine' ? 'shared' : who;
}

/** The model's answer, kept only where it makes sense; anything doubtful is left for the person to fill. */
export function quickFromModel(raw: unknown, d: QuickDefaults, categories: readonly Category[]): QuickAnswer {
  const r = (raw ?? {}) as { heard?: unknown; items?: unknown };
  const list = Array.isArray(r.items) ? (r.items as Record<string, unknown>[]) : [];
  const items = list
    .filter((x) => x && typeof x === 'object')
    .map((x): QuickItem => {
      const kind: CategoryKind = x.kind === 'income' ? 'income' : 'expense';
      const said = (WHOSE as readonly unknown[]).includes(x.whose) ? (x.whose as Whose) : d.whose;
      const whose = kind === 'income' ? 'mine' : said;
      const code = text(x.currency, 8).toUpperCase();
      const currency = /^[A-Z]{3}$/.test(code) ? code : d.currency;
      const minor = typeof x.amount === 'number' && Number.isFinite(x.amount) ? Math.round(x.amount * 100) : 0;
      const max = currency === 'PLN' ? AMOUNT_MAX : ORIGINAL_MAX;
      const category = categoriesOf(categories, quickLedger(kind, whose, d.who), kind).find(
        (c) => c.id === x.categoryId && !c.archived,
      );
      return {
        kind,
        amount: minor > 0 && minor <= max ? minor : null,
        currency,
        note: text(x.note, NOTE_MAX),
        whose,
        categoryId: category?.id ?? '',
        date: typeof x.date === 'string' && isIsoDate(x.date) ? x.date : today(),
        tag: category?.deduction && whose === 'mine' ? cleanTag(text(x.tag, NOTE_MAX)) : '',
      };
    })
    // Nothing said about it at all: not an entry.
    .filter((x) => x.amount !== null || x.note !== '' || x.categoryId !== '');
  return { heard: text(r.heard, QUICK_TEXT_MAX), items };
}

/** Several entries as rows of the review list, and the names of those with no amount, which are left out. */
export function rowsFromQuick(items: readonly QuickItem[], who: Person): { rows: BankRow[]; missing: string[] } {
  const rows: BankRow[] = [];
  const missing: string[] = [];
  for (const x of items) {
    if (x.amount === null) {
      missing.push(x.note || 'без назви');
      continue;
    }
    rows.push({
      key: newKey(),
      include: true,
      kind: x.kind,
      date: x.date,
      // Still in its currency until a rate converts it, as for a bank payment.
      amount: x.amount as Grosze,
      merchant: x.note,
      ledger: quickLedger(x.kind, x.whose, who),
      split: x.kind === 'expense' ? fromWhose(x.whose).split : 'none',
      categoryId: x.categoryId || OTHER_ID[x.kind],
      foreignCurrency: x.currency === 'PLN' ? null : x.currency,
      original: null,
      tag: x.tag,
    });
  }
  return { rows, missing };
}
