import { describe, expect, it } from 'vitest';
import { debtBalance, type Debt } from '../../src/data/debts';

let n = 0;
const debt = (over: Partial<Debt>): Debt => ({
  id: String(++n),
  debtor: 'his',
  creditor: 'her',
  amount: 1000,
  note: '',
  date: '2026-12-06',
  status: 'open',
  repaidOn: null,
  createdBy: 'her',
  linked: false,
  pending: false,
  ...over,
});

describe('debtBalance', () => {
  it('nets open Debts both ways', () => {
    const debts = [debt({ amount: 5000 }), debt({ debtor: 'her', creditor: 'his', amount: 2000 })];
    expect(debtBalance(debts)).toEqual({ debtor: 'his', creditor: 'her', amount: 3000 });
  });

  it('ignores repaid Debts', () => {
    expect(debtBalance([debt({ status: 'repaid' })])).toBeNull();
  });

  it('is null when it evens out', () => {
    expect(debtBalance([debt({ amount: 1000 }), debt({ debtor: 'her', creditor: 'his', amount: 1000 })])).toBeNull();
  });

  it('can go the other way', () => {
    expect(debtBalance([debt({ debtor: 'her', creditor: 'his', amount: 250 })])).toEqual({
      debtor: 'her',
      creditor: 'his',
      amount: 250,
    });
  });
});
