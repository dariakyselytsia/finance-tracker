import { CURRENCY_SIGN } from './currency';
import type { IsoDate } from './dates';

/** Amounts are integers in grosze (1 zł = 100) everywhere outside the UI. */
export type Grosze = number;

/** 1 000 000 zł: far above any real Transaction, it only catches typos. */
export const AMOUNT_MAX: Grosze = 100_000_000;

/**
 * Parses what a person types ("12", "12,5", "12.50", "1 234,99") into grosze.
 * Returns null for anything that isn't a positive amount with at most two decimals.
 */
export function parseAmount(input: string, max: number = AMOUNT_MAX): Grosze | null {
  const s = input.replace(/[\s ]/g, '').replace(',', '.');
  const m = /^(\d+)(?:\.(\d{0,2}))?$/.exec(s);
  if (!m) return null;
  const grosze = Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0'));
  return grosze > 0 && grosze <= max ? grosze : null;
}

const whole = new Intl.NumberFormat('uk-UA', { maximumFractionDigits: 0 });
const cents = new Intl.NumberFormat('uk-UA', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/**
 * The Display currency: what amounts are shown in instead of złoty, all at
 * one rate (złoty per unit, NBP's of the day). Only how amounts look:
 * everything is kept, added up and saved in grosze. Set by the app before it
 * renders; null shows złoty.
 */
export interface DisplayCurrency {
  currency: string;
  rate: number;
  /** The day NBP published the rate. */
  date: IsoDate;
}

let display: DisplayCurrency | null = null;

export function setDisplayCurrency(d: DisplayCurrency | null): void {
  display = d;
}

export function displayCurrency(): DisplayCurrency | null {
  return display;
}

/** An amount in grosze in the Display currency's minor units (cents, kopecks); grosze when it's złoty. */
export function toDisplay(grosze: Grosze): number {
  return display ? Math.round(grosze / display.rate) : grosze;
}

/** The Display currency's sign: "zł", "€". */
export function displaySign(): string {
  return display ? (CURRENCY_SIGN[display.currency] ?? display.currency) : 'zł';
}

const withSign = (minor: number, sign: string) => `${(minor % 100 === 0 ? whole : cents).format(minor / 100)} ${sign}`;

/** "45 zł", "12,50 €", "1 234 ₴": in the Display currency. Decimals only when there are any. */
export function formatMoney(grosze: Grosze): string {
  return withSign(toDisplay(grosze), displaySign());
}

/** In the Display currency, rounded to whole units: for short lists and columns. */
export function formatMoneyWhole(grosze: Grosze): string {
  return withSign(Math.round(toDisplay(grosze) / 100) * 100, displaySign());
}

/** Always in złoty: beside fields typed in złoty, whatever the Display currency. */
export function formatPln(grosze: Grosze): string {
  return withSign(grosze, 'zł');
}

/** The value to put back into an amount input when editing: "12,5" → "12,50". */
export function amountInputValue(grosze: Grosze): string {
  return grosze % 100 === 0 ? String(grosze / 100) : (grosze / 100).toFixed(2).replace('.', ',');
}
