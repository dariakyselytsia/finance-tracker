import { describe, expect, it } from 'vitest';
import type { Debt } from '../../src/data/debts';
import {
  categoryTrends,
  groupTrends,
  monthCategories,
  monthSummaries,
  nextWindowEnd,
  percentChange,
  previousWindowEnd,
  windowMonths,
  type CategoryTrend,
} from '../../src/data/overview';
import type { Transaction } from '../../src/data/transactions';

let n = 0;
const tx = (over: Partial<Transaction>): Transaction => ({
  id: String(++n),
  owner: 'her',
  original: null,
  kind: 'expense',
  amount: 1000,
  date: '2026-12-06',
  categoryId: 'groceries',
  shared: false,
  split: 'none',
  note: '',
  tag: '',
  receiptId: null,
  pending: false,
  ...over,
});

const debt = (over: Partial<Debt>): Debt => ({
  id: String(++n),
  debtor: 'his',
  creditor: 'her',
  amount: 5000,
  note: '',
  date: '2026-11-20',
  status: 'repaid',
  writtenOff: 0,
  repaidOn: '2026-12-02',
  writtenOffOn: null,
  createdBy: 'her',
  linked: true,
  pending: false,
  ...over,
});

describe('the window', () => {
  it('is twelve months ending at the given one', () => {
    const months = windowMonths('2026-12', '2020-01');
    expect(months).toHaveLength(12);
    expect(months[0]).toBe('2026-01');
    expect(months[11]).toBe('2026-12');
  });

  it('starts at the first Transaction when that is more recent', () => {
    expect(windowMonths('2026-12', '2026-10')).toEqual(['2026-10', '2026-11', '2026-12']);
  });

  it('goes back only while there are older Transactions', () => {
    expect(previousWindowEnd(windowMonths('2026-12', '2025-03'), '2025-03')).toBe('2025-12');
    expect(previousWindowEnd(windowMonths('2026-12', '2026-01'), '2026-01')).toBeNull();
    expect(previousWindowEnd(windowMonths('2026-12', null), null)).toBeNull();
  });

  it('goes forward twelve months, but never past now', () => {
    expect(nextWindowEnd('2024-12', '2026-12')).toBe('2025-12');
    expect(nextWindowEnd('2026-06', '2026-12')).toBe('2026-12');
    expect(nextWindowEnd('2026-12', '2026-12')).toBeNull();
  });
});

describe('monthSummaries', () => {
  const months = ['2026-11', '2026-12'];

  it('counts expenses as paid, Splits included', () => {
    const [nov, dec] = monthSummaries(
      months,
      [
        tx({ amount: 10000, shared: true, split: 'half' }),
        tx({ amount: 500, date: '2026-11-03' }),
        tx({ kind: 'income', amount: 300000 }),
      ],
      [],
      'her',
    );
    expect(nov).toMatchObject({ expenses: 500, income: 0, balance: -500 });
    expect(dec).toMatchObject({ expenses: 10000, income: 300000, balance: 290000 });
  });

  it('takes Deductions (taxes) from income in their month, not from expenses', () => {
    const isDeduction = (t: Pick<Transaction, 'categoryId'>) => t.categoryId === 'taxes';
    const [nov, dec] = monthSummaries(
      months,
      [
        tx({ kind: 'income', amount: 500000 }),
        tx({ amount: 20000 }),
        tx({ categoryId: 'taxes', amount: 90000, tag: 'ZUS' }),
        tx({ categoryId: 'taxes', amount: 30000, tag: 'PIT' }),
        tx({ categoryId: 'taxes', amount: 5000, date: '2026-11-20', tag: 'ZUS' }),
      ],
      [],
      'her',
      isDeduction,
    );
    expect(nov).toMatchObject({ expenses: 0, gross: 0, income: -5000, balance: -5000 });
    expect(dec).toMatchObject({ expenses: 20000, gross: 500000, income: 380000, balance: 360000 });
    expect(dec.deductions).toEqual([
      { categoryId: 'taxes', tag: 'ZUS', amount: 90000 },
      { categoryId: 'taxes', tag: 'PIT', amount: 30000 },
    ]);
  });

  it('counts a repaid linked Debt as income for the creditor and an expense for the debtor, in the month repaid', () => {
    const debts = [debt({})];
    const her = monthSummaries(months, [], debts, 'her');
    const his = monthSummaries(months, [], debts, 'his');
    expect(her[0].income).toBe(0);
    expect(her[1]).toMatchObject({ income: 5000, debtsIn: 5000, expenses: 0 });
    expect(his[1]).toMatchObject({ expenses: 5000, debtsOut: 5000, income: 0 });
  });

  it('leaves out open, manual and shared-Ledger Debts', () => {
    const debts = [debt({ status: 'open', repaidOn: null }), debt({ linked: false })];
    expect(monthSummaries(months, [], debts, 'her')[1].income).toBe(0);
    expect(monthSummaries(months, [], [debt({})], 'shared')[1].expenses).toBe(0);
  });

  it('splits the shared Ledger by who paid', () => {
    const s = monthSummaries(
      months,
      [tx({ shared: true, amount: 700 }), tx({ owner: 'his', shared: true, amount: 300 })],
      [],
      'shared',
    );
    expect(s[1]).toMatchObject({ expenses: 1000, paid: { her: 700, his: 300 } });
  });
});

describe('categoryTrends', () => {
  it('sums each Category per month, largest first, with repaid Debts as their own row', () => {
    const months = ['2026-11', '2026-12'];
    const txs = [
      tx({ amount: 100, date: '2026-11-02' }),
      tx({ amount: 200 }),
      tx({ amount: 1000, categoryId: 'groceries', shared: true }),
      tx({ kind: 'income', amount: 99999, categoryId: 'salary' }),
    ];
    const summaries = monthSummaries(months, txs, [debt({ debtor: 'her', creditor: 'his' })], 'her');
    const trends = categoryTrends(months, txs, summaries);
    expect(trends.map((t) => [t.key, t.total, t.perMonth])).toEqual([
      ['debts', 5000, [0, 5000]],
      ['shared/groceries', 1000, [0, 1000]],
      ['her/groceries', 300, [100, 200]],
    ]);
  });
});

describe('percentChange', () => {
  it('rounds to whole percent and has nothing to compare with zero', () => {
    expect(percentChange(1000, 1125)).toBe(13);
    expect(percentChange(1000, 500)).toBe(-50);
    expect(percentChange(0, 500)).toBeNull();
  });
});

describe('monthCategories', () => {
  const trend = (key: string, perMonth: number[]): CategoryTrend => ({
    key,
    ledger: 'her',
    categoryId: key,
    total: perMonth.reduce((a, b) => a + b, 0),
    perMonth,
  });

  it('puts each Category beside the average of the three months before, largest first', () => {
    const rows = monthCategories([trend('food', [900, 100, 200, 300, 500]), trend('cafe', [0, 0, 0, 600, 700])], 4);
    expect(rows.map((r) => [r.key, r.amount, r.usual, r.order])).toEqual([
      ['cafe', 700, 200, 1],
      ['food', 500, 200, 0],
    ]);
    expect(rows[0].parts).toEqual([{ key: 'cafe', ledger: 'her', categoryId: 'cafe', amount: 700, usual: 200 }]);
  });

  it('joins Categories of one group, personal first, ordered by their total together', () => {
    const shared = { ...trend('shared/food', [400, 400]), ledger: 'shared' as const };
    const rows = monthCategories([shared, trend('cafe', [500, 500]), trend('food', [100, 200])], 1, (t) =>
      t.key.replace('shared/', ''),
    );
    expect(rows.map((r) => [r.key, r.amount, r.usual, r.order])).toEqual([
      ['food', 600, 500, 0],
      ['cafe', 500, 500, 1],
    ]);
    expect(rows[0].parts.map((p) => p.key)).toEqual(['food', 'shared/food']);
  });

  it('averages fewer months at the start, and has no usual for the first', () => {
    expect(monthCategories([trend('food', [300, 500])], 1)[0].usual).toBe(300);
    expect(monthCategories([trend('food', [300, 500])], 0)[0].usual).toBeNull();
  });

  it('keeps a Category spent on before but not this month, and drops one never spent on', () => {
    const rows = monthCategories([trend('gifts', [600, 0]), trend('tax', [0, 0])], 1);
    expect(rows.map((r) => [r.key, r.amount, r.usual])).toEqual([['gifts', 0, 600]]);
    expect(rows[0].parts).toHaveLength(1);
  });
});

describe('groupTrends', () => {
  const trend = (key: string, perMonth: number[], ledger: 'her' | 'shared' = 'her'): CategoryTrend => ({
    key,
    ledger,
    categoryId: key,
    total: perMonth.reduce((a, b) => a + b, 0),
    perMonth,
  });

  it('sums trends of one group month by month, personal first, largest total first', () => {
    const groups = groupTrends(
      [trend('shared/food', [300, 100], 'shared'), trend('cafe', [500, 0]), trend('food', [50, 200])],
      (t) => t.key.replace('shared/', ''),
    );
    expect(groups.map((g) => [g.key, g.total, g.perMonth])).toEqual([
      ['food', 650, [350, 300]],
      ['cafe', 500, [500, 0]],
    ]);
    expect(groups[0].parts.map((p) => p.key)).toEqual(['food', 'shared/food']);
  });
});
