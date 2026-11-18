import { normalizeName, type Category } from '../../data/categories';
import type { LedgerId } from '../../data/types';
import { SERIES } from './charts';

/** Categories with a colour of their own in charts; the rest share one neutral. */
export const OWN_COLORS = SERIES.categories.length;

/** A Category's name, or "Повернення боргів" for the repaid Debts row (no Ledger). */
export function namer(categories: readonly Category[]) {
  return (c: { ledger: LedgerId | null; categoryId: string | null }) =>
    c.ledger && c.categoryId
      ? (categories.find((x) => x.ledger === c.ledger && x.id === c.categoryId)?.name ?? 'Без категорії')
      : 'Повернення боргів';
}

/** Groups a personal and a shared Category of the same name, so they read as one. */
export function byName(name: ReturnType<typeof namer>) {
  return (t: { key: string; ledger: LedgerId | null; categoryId: string | null }) =>
    t.ledger ? `name:${normalizeName(name(t)).toLocaleLowerCase('uk')}` : t.key;
}

/** A group's colour from its place in the window's order, so it stays put from month to month. */
export const groupColor = (order: number) => (order < OWN_COLORS ? SERIES.categories[order] : SERIES.others);

/** The shared part of a Category beside the personal one: the same colour, lighter. */
export const shade = (color: string) => `color-mix(in srgb, ${color} var(--cat-shade, 45%), var(--bg))`;
