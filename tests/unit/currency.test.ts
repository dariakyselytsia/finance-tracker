import { describe, expect, it } from 'vitest';
import { formatCurrency, formatRate, impliedRate, latestRate, rateLabel, toPln } from '../../src/data/currency';

describe('converting', () => {
  it('turns minor units into grosze at a rate, rounding to the grosz', () => {
    expect(toPln(1000, 4.4395)).toBe(4440);
    expect(toPln(30000, 0.0973)).toBe(2919);
  });

  it('finds the rate a złoty amount implies', () => {
    expect(impliedRate(4500, 1000)).toBe(4.5);
    expect(impliedRate(2919, 30000)).toBe(0.0973);
  });
});

describe('latestRate', () => {
  const answer = {
    rates: [
      { effectiveDate: '2026-12-03', mid: 4.41 },
      { effectiveDate: '2026-12-04', mid: 4.43 },
      { effectiveDate: '2026-12-07', mid: 4.44 },
    ],
  };

  it('takes the last rate published on or before the day', () => {
    expect(latestRate(answer, '2026-12-06')).toEqual({ rate: 4.43, date: '2026-12-04' });
    expect(latestRate(answer, '2026-12-07')).toEqual({ rate: 4.44, date: '2026-12-07' });
  });

  it('has nothing for an odd answer or a day before every rate', () => {
    expect(latestRate(answer, '2026-12-01')).toBeNull();
    expect(latestRate({}, '2026-12-07')).toBeNull();
    expect(latestRate(null, '2026-12-07')).toBeNull();
  });
});

describe('formatting', () => {
  it('writes amounts with the sign after, decimals only when there are any', () => {
    expect(formatCurrency(1000, 'EUR')).toBe('10 €');
    expect(formatCurrency(1250, 'USD')).toBe('12,50 $');
    expect(formatCurrency(30000, 'UAH').replace(/\s/g, ' ')).toBe('300 ₴');
    expect(formatCurrency(1500, 'CZK')).toBe('15 CZK');
  });

  it('writes rates as NBP prints them', () => {
    expect(formatRate(4.4395)).toBe('4,4395');
    expect(formatRate(4.5)).toBe('4,50');
  });

  it('labels a rate per whichever unit is worth more', () => {
    expect(rateLabel('EUR', 4.2365)).toBe('1 € = 4,2365 zł');
    expect(rateLabel('UAH', 0.0912)).toBe('1 zł = 10,9649 ₴');
  });
});
