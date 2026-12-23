import type { LedgerId } from './types';

export type CategoryKind = 'expense' | 'income';

export interface Category {
  id: string;
  ledger: LedgerId;
  name: string;
  kind: CategoryKind;
  archived: boolean;
  /** True only for Other, which can't be renamed, archived or deleted. */
  isOther: boolean;
  order: number;
  /**
   * A Deduction Category (taxes, ZUS): its expenses are taken from income, not
   * spent, so they stay out of expenses and make income net.
   */
  deduction?: boolean;
  /** Tags used on its Transactions before, offered again. */
  tags?: string[];
}

export const TAG_MAX = 30;

/** Offered for a Deduction Category before any Tag of its own is used. */
export const COMMON_TAX_TAGS = ['ZUS', 'Składka zdrowotna', 'PIT', 'ЄП', 'ЄСВ', 'ВЗ'];

/** Tags to offer on a Transaction in `c`: its own first, then the common ones. */
export function tagSuggestions(c: Category | undefined): string[] {
  if (!c?.deduction) return [];
  const own = c.tags ?? [];
  const seen = new Set(own.map((t) => t.toLocaleLowerCase('uk')));
  return [...own, ...COMMON_TAX_TAGS.filter((t) => !seen.has(t.toLocaleLowerCase('uk')))];
}

/** A Tag as saved: single spaces, trimmed, at most TAG_MAX characters. */
export function cleanTag(tag: string): string {
  return normalizeName(tag).slice(0, TAG_MAX);
}

export const NAME_MAX = 40;

/** Other lives at a fixed id per kind, so code (and the receipt scan) can find it. */
export const OTHER_ID: Record<CategoryKind, string> = {
  expense: 'other-expense',
  income: 'other-income',
};

/** The shared Ledger holds only Shared expenses, so it has no income Categories. */
export const LEDGER_KINDS: Record<LedgerId, readonly CategoryKind[]> = {
  her: ['expense', 'income'],
  his: ['expense', 'income'],
  shared: ['expense'],
};

export function byOrder(a: Category, b: Category): number {
  return a.order - b.order || a.name.localeCompare(b.name, 'uk');
}

/** Categories of one Ledger and kind, Other last. */
export function categoriesOf(all: readonly Category[], ledger: LedgerId, kind: CategoryKind): Category[] {
  return all
    .filter((c) => c.ledger === ledger && c.kind === kind)
    .sort((a, b) => Number(a.isOther) - Number(b.isOther) || byOrder(a, b));
}

/** A Category's name in a Ledger, or 'Без категорії' when it is gone. */
export function categoryName(all: readonly Category[], ledger: LedgerId, id: string): string {
  return all.find((c) => c.ledger === ledger && c.id === id)?.name ?? 'Без категорії';
}

/** Collapses inner whitespace and trims, so " Їжа  вдома " becomes "Їжа вдома". */
export function normalizeName(name: string): string {
  return name.replace(/\s+/g, ' ').trim();
}

function sameName(a: string, b: string): boolean {
  return normalizeName(a).toLocaleLowerCase('uk') === normalizeName(b).toLocaleLowerCase('uk');
}

/**
 * Why a name can't be used for a Category in this Ledger and kind, or null if it can.
 * `exceptId` is the Category being renamed.
 */
export function nameProblem(name: string, siblings: readonly Category[], exceptId?: string): string | null {
  const clean = normalizeName(name);
  if (!clean) return 'Назва не може бути порожньою';
  if (clean.length > NAME_MAX) return `Назва довша за ${NAME_MAX} символів`;
  const clash = siblings.find((c) => c.id !== exceptId && sameName(c.name, clean));
  if (clash) return clash.archived ? 'Така Категорія вже є в архіві' : 'Така Категорія вже є';
  return null;
}

/**
 * Names to suggest when creating a Category: every Category name from all three
 * Ledgers, so both people tend to reuse the same names, minus names this Ledger
 * and kind already have.
 */
export function nameSuggestions(all: readonly Category[], ledger: LedgerId, kind: CategoryKind): string[] {
  const taken = all.filter((c) => c.ledger === ledger && c.kind === kind);
  const seen = new Map<string, string>();
  for (const c of all) {
    if (c.isOther || taken.some((t) => sameName(t.name, c.name))) continue;
    const key = c.name.toLocaleLowerCase('uk');
    if (!seen.has(key)) seen.set(key, c.name);
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b, 'uk'));
}

/** Order for a new Category: after every existing non-Other one. */
export function nextOrder(siblings: readonly Category[]): number {
  return siblings.filter((c) => !c.isOther).reduce((max, c) => Math.max(max, c.order), 0) + 1;
}

/** Where a Category's Transactions can be moved: active Categories of the same Ledger and kind. */
export function moveTargets(all: readonly Category[], from: Category): Category[] {
  return categoriesOf(all, from.ledger, from.kind).filter((c) => c.id !== from.id && !c.archived);
}
