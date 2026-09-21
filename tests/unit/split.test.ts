import { describe, expect, it } from 'vitest';
import {
  fromWhose,
  owedFor,
  planDebtSync,
  receiptOwed,
  whoseOf,
  WHOSE,
  type LinkedDebtState,
} from '../../src/data/split';

describe('Whose expense', () => {
  it('round-trips through shared + Split', () => {
    for (const w of WHOSE) {
      const { shared, split } = fromWhose(w);
      expect(whoseOf(shared, split)).toBe(w);
    }
  });

  it('never splits a personal expense', () => {
    expect(fromWhose('mine')).toEqual({ shared: false, split: 'none' });
    expect(whoseOf(false, 'half')).toBe('mine');
  });
});

describe('owedFor', () => {
  it('is half, all or nothing', () => {
    expect(owedFor(1000, 'half')).toBe(500);
    expect(owedFor(999, 'half')).toBe(500);
    expect(owedFor(1000, 'all')).toBe(1000);
    expect(owedFor(1000, 'none')).toBe(0);
  });
});

describe('receiptOwed', () => {
  it('sums split shared lines, ignoring personal lines and deposits', () => {
    const lines = [
      { ledger: 'shared' as const, split: 'half' as const, total: 799 },
      { ledger: 'shared' as const, split: 'half' as const, total: 1 },
      { ledger: 'shared' as const, split: 'all' as const, total: 1599 },
      { ledger: 'shared' as const, split: 'none' as const, total: 1000 },
      { ledger: 'her' as const, split: 'all' as const, total: 5000 },
      { ledger: 'shared' as const, split: 'all' as const, total: 50, deposit: true },
    ];
    // 399.5 + 0.5 + 1599 = 1999
    expect(receiptOwed(lines)).toBe(1999);
  });
});

describe('planDebtSync', () => {
  const want = { amount: 500, note: 'Lidl', date: '2026-12-06' };
  const open: LinkedDebtState = { status: 'open', writtenOff: 0, ...want };

  it('creates a Debt when something becomes owed', () => {
    expect(planDebtSync(null, want)).toBe('create');
    expect(planDebtSync(null, { ...want, amount: 0 })).toBe('none');
  });

  it('follows an open Debt, and deletes it when nothing is owed', () => {
    expect(planDebtSync(open, want)).toBe('none');
    expect(planDebtSync(open, { ...want, amount: 700 })).toBe('update');
    expect(planDebtSync(open, { ...want, date: '2026-12-07' })).toBe('update');
    expect(planDebtSync(open, { ...want, amount: 0 })).toBe('delete');
  });

  it('leaves a repaid Debt alone', () => {
    expect(planDebtSync({ ...open, status: 'repaid' }, { ...want, amount: 9999 })).toBe('none');
    expect(planDebtSync({ ...open, status: 'repaid' }, { ...want, amount: 0 })).toBe('none');
  });

  it('leaves a written-off Debt alone, even one written off in part', () => {
    expect(planDebtSync({ ...open, status: 'written-off', writtenOff: 500 }, { ...want, amount: 0 })).toBe('none');
    expect(planDebtSync({ ...open, writtenOff: 100 }, { ...want, amount: 9999 })).toBe('none');
    expect(planDebtSync({ ...open, writtenOff: 100 }, { ...want, amount: 0 })).toBe('none');
  });
});
