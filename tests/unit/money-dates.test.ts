import { afterEach, describe, expect, it } from 'vitest';
import {
  amountInputValue,
  formatMoney,
  formatMoneyWhole,
  formatPln,
  parseAmount,
  setDisplayCurrency,
  toDisplay,
} from '../../src/data/money';
import { addMonths, dateLabel, dayLabel, isIsoDate, monthLabel, monthRange } from '../../src/data/dates';

// Intl uses a narrow no-break space as the group separator; compare with plain spaces.
const plain = (s: string) => s.replace(/[  ]/g, ' ');

describe('parseAmount', () => {
  it.each([
    ['12', 1200],
    ['12,5', 1250],
    ['12.50', 1250],
    ['0,01', 1],
    ['1 234,99', 123499],
    [' 7 ', 700],
  ])('parses %j as %d grosze', (input, grosze) => {
    expect(parseAmount(input)).toBe(grosze);
  });

  it.each(['', '0', '0,00', '-5', '12,345', 'abc', '1,2,3', '2000000'])('rejects %j', (input) => {
    expect(parseAmount(input)).toBeNull();
  });
});

describe('formatMoney', () => {
  it('drops decimals for whole złoty', () => {
    expect(plain(formatMoney(4500))).toBe('45 zł');
    expect(plain(formatMoney(123400))).toBe('1 234 zł');
  });

  it('shows two decimals otherwise', () => {
    expect(plain(formatMoney(1250))).toBe('12,50 zł');
  });
});

describe('Display currency', () => {
  afterEach(() => setDisplayCurrency(null));

  it('shows every amount in it at one rate, and złoty where asked', () => {
    setDisplayCurrency({ currency: 'EUR', rate: 4.24, date: '2026-12-11' });
    expect(toDisplay(4240)).toBe(1000);
    expect(plain(formatMoney(4240))).toBe('10 €');
    expect(plain(formatMoney(1000))).toBe('2,36 €');
    expect(plain(formatMoneyWhole(1000))).toBe('2 €');
    expect(plain(formatPln(1000))).toBe('10 zł');
  });

  it('is złoty when none is set', () => {
    expect(toDisplay(1234)).toBe(1234);
    expect(plain(formatMoneyWhole(12350))).toBe('124 zł');
  });
});

describe('amountInputValue', () => {
  it('round-trips through parseAmount', () => {
    for (const g of [1, 1250, 4500, 123499]) expect(parseAmount(amountInputValue(g))).toBe(g);
  });
});

describe('months', () => {
  it('adds months across years', () => {
    expect(addMonths('2026-12', 1)).toBe('2027-01');
    expect(addMonths('2026-01', -1)).toBe('2025-12');
  });

  it('gives a half-open range for queries', () => {
    expect(monthRange('2026-12')).toEqual(['2026-12-01', '2027-01-01']);
  });

  it('labels a month', () => {
    expect(monthLabel('2026-12')).toBe('грудень 2026');
  });
});

describe('dayLabel', () => {
  it('says today and yesterday, across a month boundary', () => {
    expect(dayLabel('2026-12-01', '2026-12-01')).toBe('сьогодні');
    expect(dayLabel('2026-11-30', '2026-12-01')).toBe('вчора');
  });

  it('names other days with month and weekday', () => {
    expect(dayLabel('2026-12-06', '2026-12-20')).toBe('6 грудня, неділя');
  });
});

describe('isIsoDate', () => {
  it('accepts real dates only', () => {
    expect(isIsoDate('2026-02-28')).toBe(true);
    expect(isIsoDate('2026-02-30')).toBe(false);
    expect(isIsoDate('2026-2-3')).toBe(false);
  });
});

describe('dateLabel', () => {
  it('gives day, month and year', () => {
    expect(dateLabel('2026-12-06')).toBe('6 грудня 2026');
  });
});
