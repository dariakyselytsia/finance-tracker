import type { IsoDate } from './dates';
import type { Grosze } from './money';
import type { ComparableUnit, PackUnit, QtyUnit } from './receipts';

/** One bought product with its Comparable price: a Receipt line plus its Receipt's Store and date. */
export interface PricePoint {
  /** Unique: the line's path. */
  key: string;
  /** The Generic name (or what was printed, when there's none). */
  name: string;
  store: string;
  date: IsoDate;
  price: Grosze;
  unit: ComparableUnit;
  qty: number;
  qtyUnit: QtyUnit;
  packAmount: number | null;
  packUnit: PackUnit | null;
  total: Grosze;
  /** The other person's private purchase, there only to compare prices with. */
  theirs?: boolean;
}

/** Products and Stores compare case-insensitively: "Молоко" is "молоко". */
export const nameKey = (name: string) => name.trim().toLocaleLowerCase('uk');

/**
 * The other person's private purchases stay only for products you bought
 * yourself or together too: their beer sits beside yours to compare prices,
 * but pasta only they buy stays theirs.
 */
export function withTheirsToCompare(points: readonly PricePoint[]): PricePoint[] {
  const known = new Set(points.filter((p) => !p.theirs).map((p) => nameKey(p.name)));
  return points.filter((p) => !p.theirs || known.has(nameKey(p.name)));
}

const STORE_NONE = 'без магазину';

/** The spelling seen most often for each key. */
function spellings(items: readonly string[]): Map<string, string> {
  const counts = new Map<string, Map<string, number>>();
  for (const raw of items) {
    const s = raw.trim();
    const k = nameKey(s);
    const c = counts.get(k) ?? new Map<string, number>();
    c.set(s, (c.get(s) ?? 0) + 1);
    counts.set(k, c);
  }
  return new Map([...counts].map(([k, c]) => [k, [...c].sort((a, b) => b[1] - a[1])[0][0]]));
}

export interface Product {
  key: string;
  name: string;
  /** How many times it was bought. */
  count: number;
}

/** Every product bought, alphabetically. */
export function productList(points: readonly PricePoint[]): Product[] {
  const names = spellings(points.map((p) => p.name));
  const counts = new Map<string, number>();
  for (const p of points) counts.set(nameKey(p.name), (counts.get(nameKey(p.name)) ?? 0) + 1);
  return [...counts]
    .map(([key, count]) => ({ key, name: names.get(key) ?? key, count }))
    .sort((a, b) => a.name.localeCompare(b.name, 'uk'));
}

/** Products whose name contains the search text. */
export function searchProducts(products: readonly Product[], search: string): Product[] {
  const q = nameKey(search);
  return q ? products.filter((p) => p.key.includes(q)) : [...products];
}

export interface StorePrice {
  /** Store as most often spelled. */
  store: string;
  /** The latest Comparable price there. */
  last: Grosze;
  lastDate: IsoDate;
  lowest: Grosze;
  count: number;
}

export interface PriceHistory {
  /** The unit prices are compared in. */
  unit: ComparableUnit;
  /** Every unit the product was priced in, the most common first. */
  units: ComparableUnit[];
  /** Priced in `unit` (price and unit as compared), oldest first, with Store names unified. */
  points: PricePoint[];
  /** Every purchase whatever its unit, oldest first, with Store names unified. */
  all: PricePoint[];
  /** Cheapest latest price first. */
  stores: StorePrice[];
}

/**
 * A purchase's price per `unit`: its Comparable price, or per piece for
 * anything bought in pieces (3 × 105 g for 8,10 zł is 2,70 zł/pcs). Null when
 * it can't be: weighed goods have no pieces.
 */
export function priceIn(p: PricePoint, unit: ComparableUnit): Grosze | null {
  if (p.unit === unit) return p.price;
  if (unit === 'pcs' && p.qtyUnit === 'pcs' && p.qty > 0) return Math.round(p.total / p.qty);
  return null;
}

/**
 * Price history of one product, compared in one unit: a product priced per
 * different units (some per kg, some per piece, when the Pack size wasn't
 * known) can't be compared across them. `unit` picks one; else the most
 * common one. Anything bought in pieces can also be compared per piece.
 */
export function priceHistory(points: readonly PricePoint[], key: string, unit?: ComparableUnit): PriceHistory | null {
  const mine = points.filter((p) => nameKey(p.name) === key);
  if (mine.length === 0) return null;
  const counts = new Map<ComparableUnit, number>();
  for (const p of mine) counts.set(p.unit, (counts.get(p.unit) ?? 0) + 1);
  const units = [...counts].sort((a, b) => b[1] - a[1]).map(([u]) => u);
  if (!units.includes('pcs') && mine.some((p) => priceIn(p, 'pcs') !== null)) units.push('pcs');
  const chosen = unit && units.includes(unit) ? unit : units[0];

  const stores = spellings(mine.map((p) => p.store || STORE_NONE));
  const all = mine
    .map((p) => ({ ...p, store: stores.get(nameKey(p.store || STORE_NONE)) ?? p.store }))
    .sort((a, b) => (a.date === b.date ? a.key.localeCompare(b.key) : a.date < b.date ? -1 : 1));
  const kept = all.flatMap((p) => {
    const price = priceIn(p, chosen);
    return price === null ? [] : [{ ...p, price, unit: chosen }];
  });

  const byStore = new Map<string, StorePrice>();
  for (const p of kept) {
    const s = byStore.get(p.store);
    if (!s) byStore.set(p.store, { store: p.store, last: p.price, lastDate: p.date, lowest: p.price, count: 1 });
    else {
      s.count += 1;
      s.lowest = Math.min(s.lowest, p.price);
      // Oldest first, so the latest one ends up last.
      s.last = p.price;
      s.lastDate = p.date;
    }
  }
  return {
    unit: chosen,
    units,
    points: kept,
    all,
    stores: [...byStore.values()].sort((a, b) => a.last - b.last || b.count - a.count),
  };
}

/** Stores by how often the product was bought there, most often first: the order they get colours in. */
export function storesByCount(points: readonly PricePoint[]): string[] {
  const counts = new Map<string, number>();
  for (const p of points) counts.set(p.store, (counts.get(p.store) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pl')).map(([s]) => s);
}

/** The latest purchase of a product, to fill in its Pack size when it is bought again. */
export function lastPurchase(points: readonly PricePoint[], key: string): PricePoint | null {
  let last: PricePoint | null = null;
  for (const p of points) if (nameKey(p.name) === key && (!last || p.date >= last.date)) last = p;
  return last;
}
