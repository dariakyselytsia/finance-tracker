import { describe, expect, it } from 'vitest';
import {
  categoryBars,
  expenseBreakdown,
  groupByDay,
  paidBy,
  totals,
  type Transaction,
} from '../../src/data/transactions';

let n = 0;
function tx(over: Partial<Transaction>): Transaction {
  return {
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
    receiptId: null,
    pending: false,
    ...over,
  };
}

describe('totals', () => {
  it('sums expenses and income and gives the difference', () => {
    const list = [tx({ amount: 3000 }), tx({ amount: 500 }), tx({ kind: 'income', amount: 10000 })];
    expect(totals(list)).toEqual({ expenses: 3500, income: 10000, balance: 6500 });
  });

  it('is all zeros for an empty month', () => {
    expect(totals([])).toEqual({ expenses: 0, income: 0, balance: 0 });
  });
});

describe('expenseBreakdown', () => {
  it('groups expenses by Category, largest first, ignoring income', () => {
    const list = [
      tx({ categoryId: 'fun', amount: 1000 }),
      tx({ categoryId: 'groceries', amount: 2000 }),
      tx({ categoryId: 'groceries', amount: 1000 }),
      tx({ kind: 'income', categoryId: 'salary', amount: 99999 }),
    ];
    expect(expenseBreakdown(list)).toEqual([
      { ledger: 'her', categoryId: 'groceries', amount: 3000, share: 0.75 },
      { ledger: 'her', categoryId: 'fun', amount: 1000, share: 0.25 },
    ]);
  });

  it('keeps a personal and a shared Category with the same id apart', () => {
    const list = [
      tx({ categoryId: 'groceries', amount: 1000 }),
      tx({ categoryId: 'groceries', shared: true, amount: 3000 }),
    ];
    expect(expenseBreakdown(list).map((b) => `${b.ledger}/${b.categoryId}`)).toEqual([
      'shared/groceries',
      'her/groceries',
    ]);
  });
});

describe('paidBy', () => {
  it('sums Shared expenses per Payer, ignoring personal ones', () => {
    const list = [
      tx({ shared: true, amount: 3000 }),
      tx({ shared: true, owner: 'his', amount: 1200 }),
      tx({ shared: false, amount: 99999 }),
    ];
    expect(paidBy(list)).toEqual({ her: 3000, his: 1200 });
  });
});

describe('groupByDay', () => {
  it('puts the newest day first and keeps order within a day', () => {
    const a = tx({ date: '2026-12-05' });
    const b = tx({ date: '2026-12-06', amount: 200 });
    const c = tx({ date: '2026-12-06', kind: 'income', amount: 500 });
    const days = groupByDay([a, b, c]);
    expect(days.map((d) => d.date)).toEqual(['2026-12-06', '2026-12-05']);
    expect(days[0].transactions).toEqual([b, c]);
    expect(days[0].balance).toBe(300);
  });
});

describe('categoryBars', () => {
  const names: Record<string, string> = {
    'her/groceries': 'Продукти',
    'shared/groceries': ' продукти ',
    'shared/fun': 'Розваги',
    'her/cafe': 'Кафе',
  };
  const nameOf = (l: string, id: string) => names[`${l}/${id}`] ?? 'Без категорії';

  it('puts a personal and a shared Category with the same name into one bar, largest first', () => {
    const list = [
      tx({ amount: 3000 }),
      tx({ amount: 2000, shared: true }),
      tx({ amount: 6000, categoryId: 'fun', shared: true }),
      tx({ amount: 1000, categoryId: 'cafe' }),
    ];
    const bars = categoryBars(expenseBreakdown(list), nameOf);
    expect(bars.map((b) => [b.amount, b.personal?.categoryId ?? null, b.shared?.categoryId ?? null])).toEqual([
      [6000, null, 'fun'],
      [5000, 'groceries', 'groceries'],
      [1000, 'cafe', null],
    ]);
    expect(bars[1].share).toBeCloseTo(5000 / 12000);
  });

  it('never puts two Categories of the same side together', () => {
    const list = [tx({ categoryId: 'a' }), tx({ categoryId: 'b' })];
    expect(categoryBars(expenseBreakdown(list), () => 'Same')).toHaveLength(2);
  });
});
