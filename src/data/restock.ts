import type { IsoDate } from './dates';
import { nameKey, type PricePoint } from './prices';
import { normalize } from './search';
import { plural } from './words';

/** «Мабуть, закінчується»: products bought often enough to tell when they run out again. */

/** On how many different days a product has to be bought before its rhythm means anything. */
export const RESTOCK_MIN_DAYS = 3;
/** Things bought almost daily would otherwise be "running low" every morning. */
const LEAST_DAYS = 2;

export interface LowProduct {
  key: string;
  name: string;
  /** Usual days between purchases: the median, so one long holiday doesn't stretch it. */
  every: number;
  /** Days since the last one. */
  since: number;
}

/** Until which day a product stays hidden after «ще є», by its key. */
export type Snoozed = Readonly<Record<string, IsoDate>>;

const dayNumber = (d: IsoDate) => Math.round(Date.parse(`${d}T12:00:00Z`) / 86_400_000);
const addDays = (d: IsoDate, n: number): IsoDate =>
  new Date(Date.parse(`${d}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

const median = (values: readonly number[]) => {
  const s = [...values].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : Math.round((s[mid - 1] + s[mid]) / 2);
};

const words = (text: string): string[] => normalize(text).match(/[\p{L}\p{N}]+/gu) ?? [];

/** Whether the list has it already: "молоко" is there for "Молоко 3,2%", and the other way round. */
function listed(name: string, items: readonly string[]): boolean {
  const own = words(name);
  return items.some((item) => {
    const other = words(item);
    const [short, long] = own.length < other.length ? [own, other] : [other, own];
    return short.length > 0 && short.every((w) => long.includes(w));
  });
}

/** Products with a rhythm to go by, however much of them is left. */
function rhythms(points: readonly PricePoint[], today: IsoDate): LowProduct[] {
  const byName = new Map<string, PricePoint[]>();
  for (const p of points) {
    if (p.date > today) continue;
    byName.set(nameKey(p.name), [...(byName.get(nameKey(p.name)) ?? []), p]);
  }
  const out: LowProduct[] = [];
  for (const [key, list] of byName) {
    const days = [...new Set(list.map((p) => p.date))].sort();
    if (days.length < RESTOCK_MIN_DAYS) continue;
    const numbers = days.map(dayNumber);
    out.push({
      key,
      // As it was written last.
      name: list.reduce((a, p) => (p.date >= a.date ? p : a)).name.trim(),
      every: Math.max(LEAST_DAYS, median(numbers.slice(1).map((n, i) => n - numbers[i]))),
      since: dayNumber(today) - numbers[numbers.length - 1],
    });
  }
  return out;
}

/**
 * What has probably run out by `today`: bought on at least RESTOCK_MIN_DAYS
 * days, and not for as long as it usually lasts, the most overdue first. What
 * is on the Shopping list already, was put off, or hasn't been bought for so
 * long that it was likely given up, is left out.
 */
export function runningLow(
  points: readonly PricePoint[],
  today: IsoDate,
  items: readonly string[],
  snoozed: Snoozed = {},
): LowProduct[] {
  return rhythms(points, today)
    .filter((p) => p.since >= p.every && p.since <= p.every * 3 + 7)
    .filter((p) => !(snoozed[p.key] > today) && !listed(p.name, items))
    .sort((a, b) => b.since / b.every - a.since / a.every || a.name.localeCompare(b.name, 'uk'));
}

/** Whether any product has been bought often enough yet. */
export const hasRhythm = (points: readonly PricePoint[], today: IsoDate) => rhythms(points, today).length > 0;

/** «Ще є»: ask again after half its usual time. */
export const snoozeUntil = (p: LowProduct, today: IsoDate): IsoDate =>
  addDays(today, Math.max(2, Math.ceil(p.every / 2)));

/** "раз на тиждень", "раз на 5 днів". */
export function everyLabel(days: number): string {
  if (days % 7 === 0 && days <= 28)
    return days === 7 ? 'раз на тиждень' : `раз на ${plural(days / 7, 'тиждень', 'тижні', 'тижнів')}`;
  return `раз на ${plural(days, 'день', 'дні', 'днів')}`;
}
