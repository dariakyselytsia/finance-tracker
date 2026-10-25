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

/** "45 zł", "12,50 zł", "1 234 zł". Decimals only when there are any. */
export function formatMoney(grosze: Grosze): string {
  const fmt = grosze % 100 === 0 ? whole : cents;
  return `${fmt.format(grosze / 100)} zł`;
}

/** The value to put back into an amount input when editing: "12,5" → "12,50". */
export function amountInputValue(grosze: Grosze): string {
  return grosze % 100 === 0 ? String(grosze / 100) : (grosze / 100).toFixed(2).replace('.', ',');
}
