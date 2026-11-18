import { describe, expect, it } from 'vitest';
import { debtBalance, debtTotals, planWriteOff, type Debt } from '../../src/data/debts';

let n = 0;
const debt = (over: Partial<Debt>): Debt => ({
  id: String(++n),
  debtor: 'his',
  creditor: 'her',
  amount: 1000,
  note: '',
  date: '2026-12-06',
  status: 'open',
  writtenOff: 0,
  repaidOn: null,
  writtenOffOn: null,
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

describe('debtTotals', () => {
  it('adds up what each person owes on open Debts, before netting', () => {
    const debts = [
      debt({ amount: 5911, writtenOff: 0 }),
      debt({ amount: 1000, writtenOff: 400 }),
      debt({ debtor: 'her', creditor: 'his', amount: 2891 }),
      debt({ debtor: 'her', creditor: 'his', amount: 700, status: 'repaid' }),
    ];
    expect(debtTotals(debts)).toEqual({ his: 6511, her: 2891 });
  });
});

describe('debtBalance with write-offs', () => {
  it('counts only what is still owed', () => {
    expect(debtBalance([debt({ amount: 5000, writtenOff: 2000 })])).toEqual({
      debtor: 'his',
      creditor: 'her',
      amount: 3000,
    });
    expect(debtBalance([debt({ status: 'written-off', writtenOff: 1000 })])).toBeNull();
  });
});

describe('planWriteOff', () => {
  const linked = (over: Partial<Debt>) => debt({ linked: true, ...over });

  it('cancels equal Debts on both sides entirely', () => {
    const plan = planWriteOff([
      linked({ id: 'a', amount: 1000 }),
      linked({ id: 'b', debtor: 'her', creditor: 'his', amount: 1000 }),
    ]);
    expect(plan).toEqual({
      amount: 1000,
      changes: [
        { id: 'b', writtenOff: 1000, full: true },
        { id: 'a', writtenOff: 1000, full: true },
      ],
    });
  });

  it('writes off the overlap: the smaller side entirely, the larger oldest first, one Debt in part', () => {
    const plan = planWriteOff([
      linked({ id: 'her1', debtor: 'her', creditor: 'his', amount: 2000, date: '2026-12-01' }),
      linked({ id: 'her2', debtor: 'her', creditor: 'his', amount: 1000, date: '2026-12-03' }),
      linked({ id: 'his1', amount: 500, date: '2026-12-02' }),
      linked({ id: 'his2', amount: 500, date: '2026-12-04' }),
    ]);
    expect(plan.amount).toBe(1000);
    expect(plan.changes).toEqual([
      { id: 'her1', writtenOff: 1000, full: false },
      { id: 'his1', writtenOff: 500, full: true },
      { id: 'his2', writtenOff: 500, full: true },
    ]);
  });

  it('continues from a Debt already written off in part', () => {
    const plan = planWriteOff([
      linked({ id: 'a', amount: 3000, writtenOff: 1000 }),
      linked({ id: 'b', debtor: 'her', creditor: 'his', amount: 2500 }),
    ]);
    expect(plan.changes).toEqual([
      { id: 'b', writtenOff: 2000, full: false },
      { id: 'a', writtenOff: 3000, full: true },
    ]);
  });

  it('leaves manual, repaid and one-sided Debts alone', () => {
    expect(planWriteOff([linked({}), debt({ debtor: 'her', creditor: 'his', linked: false })]).amount).toBe(0);
    expect(planWriteOff([linked({}), linked({ debtor: 'her', creditor: 'his', status: 'repaid' })]).amount).toBe(0);
    expect(planWriteOff([linked({}), linked({})]).changes).toEqual([]);
  });
});
