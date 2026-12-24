/** A calendar day as "YYYY-MM-DD", in the person's local time. */
export type IsoDate = string;
/** A calendar month as "YYYY-MM". */
export type Month = string;

const pad = (n: number) => String(n).padStart(2, '0');

export function toIsoDate(d: Date): IsoDate {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function today(): IsoDate {
  return toIsoDate(new Date());
}

export function monthOf(date: IsoDate): Month {
  return date.slice(0, 7);
}

export function addMonths(month: Month, delta: number): Month {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

/** [first day of the month, first day of the next month), for range queries. */
export function monthRange(month: Month): [from: IsoDate, to: IsoDate] {
  return [`${month}-01`, `${addMonths(month, 1)}-01`];
}

export function isIsoDate(s: string): s is IsoDate {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d;
}

const MONTHS = [
  'січень',
  'лютий',
  'березень',
  'квітень',
  'травень',
  'червень',
  'липень',
  'серпень',
  'вересень',
  'жовтень',
  'листопад',
  'грудень',
];
const MONTHS_GENITIVE = [
  'січня',
  'лютого',
  'березня',
  'квітня',
  'травня',
  'червня',
  'липня',
  'серпня',
  'вересня',
  'жовтня',
  'листопада',
  'грудня',
];
const WEEKDAYS = ['неділя', 'понеділок', 'вівторок', 'середа', 'четвер', "п'ятниця", 'субота'];

/** "грудень 2026" */
export function monthLabel(month: Month): string {
  const [y, m] = month.split('-').map(Number);
  return `${MONTHS[m - 1]} ${y}`;
}

/** "грудня", as in "до кінця грудня". */
export function monthGenitive(month: Month): string {
  return MONTHS_GENITIVE[Number(month.slice(5)) - 1];
}

/** "сьогодні", "вчора", or "6 грудня, неділя". */
export function dayLabel(date: IsoDate, now: IsoDate = today()): string {
  if (date === now) return 'сьогодні';
  const [y, m, d] = date.split('-').map(Number);
  const [ny, nm, nd] = now.split('-').map(Number);
  if (toIsoDate(new Date(ny, nm - 1, nd - 1)) === date) return 'вчора';
  return `${d} ${MONTHS_GENITIVE[m - 1]}, ${WEEKDAYS[new Date(y, m - 1, d).getDay()]}`;
}

/** "6 грудня 2026" */
export function dateLabel(date: IsoDate): string {
  const [y, m, d] = date.split('-').map(Number);
  return `${d} ${MONTHS_GENITIVE[m - 1]} ${y}`;
}

const MONTHS_SHORT = ['січ', 'лют', 'бер', 'кві', 'тра', 'чер', 'лип', 'сер', 'вер', 'жов', 'лис', 'гру'];

/** "гру" */
export function monthShort(month: Month): string {
  return MONTHS_SHORT[Number(month.slice(5, 7)) - 1];
}

/** "гру 26" */
export function monthShortYear(month: Month): string {
  return `${monthShort(month)} ${month.slice(2, 4)}`;
}

/** "січ – гру 2026", or "лис 25 – жов 26" across years. */
export function monthSpan(from: Month, to: Month): string {
  if (from === to) return monthLabel(from);
  return from.slice(0, 4) === to.slice(0, 4)
    ? `${monthShort(from)} – ${monthShort(to)} ${to.slice(0, 4)}`
    : `${monthShortYear(from)} – ${monthShortYear(to)}`;
}

/** "3 гру 2026" */
export function dateShort(date: IsoDate): string {
  return `${Number(date.slice(8, 10))} ${monthShort(monthOf(date))} ${date.slice(0, 4)}`;
}
