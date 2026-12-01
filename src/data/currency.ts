import type { IsoDate } from './dates';
import type { Grosze } from './money';

/**
 * Foreign currencies a person can turn on for entering amounts. Złoty is
 * always there and is what every total is in. Amounts in a currency are kept
 * in its minor units (cents, kopecks), like grosze.
 */
export const CURRENCIES = ['EUR', 'USD', 'UAH'] as const;
export type Currency = (typeof CURRENCIES)[number];

export const CURRENCY_SIGN: Record<string, string> = { PLN: 'zł', EUR: '€', USD: '$', UAH: '₴' };
export const CURRENCY_NAME: Record<Currency, string> = { EUR: 'євро', USD: 'долар', UAH: 'гривня' };

/** The amount an Expense or Income was entered in, when not in złoty. */
export interface Original {
  /** An ISO code from NBP's table A, e.g. "EUR". */
  currency: string;
  /** In the currency's minor units. */
  amount: number;
  /** Złoty per one unit, as used; kept so totals never shift. */
  rate: number;
}

/** 10 000 000 in a currency's minor units: hryvnia amounts run far above złoty ones. */
export const ORIGINAL_MAX = 10_000_000_00;

export function isCurrency(v: unknown): v is Currency {
  return typeof v === 'string' && (CURRENCIES as readonly string[]).includes(v);
}

/** The złoty amount of a foreign one. */
export function toPln(minor: number, rate: number): Grosze {
  return Math.round(minor * rate);
}

/** The rate an amount in złoty implies, rounded to what NBP publishes and a bit more. */
export function impliedRate(pln: Grosze, minor: number): number {
  return Math.round((pln / minor) * 1_000_000) / 1_000_000;
}

const whole = new Intl.NumberFormat('uk-UA', { maximumFractionDigits: 0 });
const cents = new Intl.NumberFormat('uk-UA', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** "10 €", "12,50 $", "300 ₴", "15 CZK". Decimals only when there are any. */
export function formatCurrency(minor: number, currency: string): string {
  const fmt = minor % 100 === 0 ? whole : cents;
  return `${fmt.format(minor / 100)} ${CURRENCY_SIGN[currency] ?? currency}`;
}

/** "4,4395": rates as NBP prints them. */
export function formatRate(rate: number): string {
  return rate.toLocaleString('uk-UA', { maximumFractionDigits: 4, minimumFractionDigits: 2 });
}

/** "1 € = 4,24 zł", or the other way round when a unit is worth less than a złoty: "1 zł = 10,96 ₴". */
export function rateLabel(currency: string, rate: number): string {
  const sign = CURRENCY_SIGN[currency] ?? currency;
  return rate >= 1 ? `1 ${sign} = ${formatRate(rate)} zł` : `1 zł = ${formatRate(1 / rate)} ${sign}`;
}

/** A rate from NBP and the day it was published. */
export interface NbpRate {
  rate: number;
  date: IsoDate;
}

const shift = (d: IsoDate, days: number): IsoDate =>
  new Date(Date.parse(`${d}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/**
 * From NBP's answer for a week up to the day, the latest rate published on or
 * before it: there is none on weekends and holidays, nor on the day itself before noon.
 */
export function latestRate(answer: unknown, upTo: IsoDate): NbpRate | null {
  const rates = (answer as { rates?: { effectiveDate?: unknown; mid?: unknown }[] } | null)?.rates;
  if (!Array.isArray(rates)) return null;
  let best: NbpRate | null = null;
  for (const r of rates) {
    if (typeof r.effectiveDate !== 'string' || typeof r.mid !== 'number' || r.effectiveDate > upTo) continue;
    if (!best || r.effectiveDate > best.date) best = { rate: r.mid, date: r.effectiveDate };
  }
  return best;
}

/**
 * NBP's average rate (table A) for a day, or the last one before it.
 * Free, no key, and it allows requests from the page. Remembered on the
 * device, since a published rate never changes.
 */
export async function nbpRate(currency: string, date: IsoDate, today: IsoDate): Promise<NbpRate> {
  // A future date has no rate yet: take today's.
  const day = date > today ? today : date;
  const key = `finance:rate:${currency}:${day}`;
  try {
    const cached = localStorage.getItem(key);
    if (cached) return JSON.parse(cached) as NbpRate;
  } catch {
    // Storage blocked: just ask NBP.
  }
  const url = `https://api.nbp.pl/api/exchangerates/rates/a/${currency.toLowerCase()}/${shift(day, -10)}/${day}/?format=json`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`НБП не має курсу ${currency} на ${day}`);
  const rate = latestRate(await res.json(), day);
  if (!rate) throw new Error(`НБП не має курсу ${currency} на ${day}`);
  // Today's may still be followed by a newer one later the same day; only remember past days.
  if (day < today) {
    try {
      localStorage.setItem(key, JSON.stringify(rate));
    } catch {
      // Storage full or blocked: fine without.
    }
  }
  return rate;
}
