import { describe, expect, it } from 'vitest';
import type { Debt } from '../../src/data/debts';
import type { PricePoint } from '../../src/data/prices';
import type { Transaction } from '../../src/data/transactions';
import { slidesOf, yearFacts } from '../../src/data/year';

let n = 0;
const tx = (over: Partial<Transaction>): Transaction => ({
  id: `t${++n}`,
  owner: 'her',
  original: null,
  kind: 'expense',
  amount: 1000,
  date: '2026-03-02',
  categoryId: 'food',
  shared: false,
  split: 'none',
  note: '',
  tag: '',
  receiptId: null,
  pending: false,
  ...over,
});
const point = (name: string, date: string, price: number, theirs = false): PricePoint => ({
  key: `p${++n}`,
  name,
  store: 'Lidl',
  date,
  price,
  unit: 'l',
  qty: 1,
  qtyUnit: 'pcs',
  packAmount: 1,
  packUnit: 'l',
  total: price,
  theirs,
});
const names: Record<string, string> = { food: 'Продукти', cafe: 'Кафе', rent: 'Оренда' };
const nameOf = (_: string, id: string) => names[id] ?? id;
const facts = (
  txs: Transaction[],
  o: { today?: string; income?: number; points?: PricePoint[]; debts?: Debt[] } = {},
) => yearFacts('her', 2026, o.today ?? '2027-01-05', o.income ?? 0, txs, txs, o.debts ?? [], o.points ?? [], nameOf);

describe('yearFacts', () => {
  it('has nothing to say about a year without Expenses', () => {
    expect(facts([tx({ date: '2025-12-31' }), tx({ kind: 'income' })])).toBeNull();
  });

  it('sums the year, a personal and a shared Category of one name together', () => {
    const f = facts([
      tx({ date: '2026-01-01', amount: 6000 }),
      tx({ date: '2026-02-10', amount: 2000, shared: true }),
      tx({ date: '2026-02-10', amount: 2000, categoryId: 'cafe', note: 'вечеря' }),
      tx({ date: '2027-01-02', amount: 9999 }),
    ])!;
    expect([f.from, f.to, f.days, f.spent, f.count]).toEqual(['2026-01-01', '2026-12-31', 365, 10000, 3]);
    expect(f.categories).toEqual([
      { name: 'Продукти', amount: 8000, share: 80 },
      { name: 'Кафе', amount: 2000, share: 20 },
    ]);
    expect(f.topDay).toMatchObject({ date: '2026-01-01', amount: 6000 });
    expect(f.biggest).toMatchObject({ name: 'Продукти', amount: 6000 });
    expect(f.dearest?.month).toBe('2026-01');
  });

  it('counts only whole months for the dearest and the cheapest, and none after today', () => {
    const f = facts(
      [
        tx({ date: '2026-03-20', amount: 100 }),
        tx({ date: '2026-04-05', amount: 5000 }),
        tx({ date: '2026-05-05', amount: 3000 }),
        tx({ date: '2026-06-01', amount: 10 }),
      ],
      { today: '2026-06-02' },
    )!;
    expect([f.dearest?.month, f.cheapest?.month]).toEqual(['2026-04', '2026-05']);
    expect(f.months.map((m) => m.spent)).toEqual([null, null, 100, 5000, 3000, 10, null, null, null, null, null, null]);
  });

  it('finds the longest run of days without Expenses', () => {
    const f = facts([tx({ date: '2026-12-01' }), tx({ date: '2026-12-03' }), tx({ date: '2026-12-08' })], {
      today: '2026-12-10',
    })!;
    expect(f.quiet).toEqual({ days: 7, run: 4, from: '2026-12-04', to: '2026-12-07' });
  });

  it('counts visits by Receipt, products by day, and leaves the other person’s private prices out', () => {
    const f = facts(
      [
        tx({ note: 'Lidl', receiptId: 'a' }),
        tx({ note: 'lidl ', receiptId: 'a', categoryId: 'cafe' }),
        tx({ note: 'Lidl', receiptId: 'b' }),
      ],
      {
        points: [
          point('Молоко', '2026-03-01', 400),
          point('молоко', '2026-06-01', 500),
          point('Молоко', '2026-07-01', 900, true),
        ],
      },
    )!;
    expect(f.stores).toEqual([{ name: 'Lidl', visits: 2, amount: 3000 }]);
    expect(f.products[0]).toEqual({ name: 'Молоко', times: 2, spent: 900 });
    expect(f.dearer).toEqual([{ name: 'Молоко', unit: 'l', first: 400, last: 500, change: 25 }]);
  });

  it('shows what the two paid, and keeps a slide only when there is enough for it', () => {
    const f = facts([tx({ shared: true, amount: 300 }), tx({ shared: true, owner: 'his', amount: 700 })], {
      today: '2026-03-05',
    })!;
    expect(f.two).toMatchObject({ her: 300, his: 700, count: 2, repaid: 0 });
    expect(slidesOf(f)).toEqual(['cover', 'numbers', 'topDay', 'biggest', 'quiet', 'two', 'finale']);
  });

  it('names the character by the most telling sign', () => {
    const daily = Array.from({ length: 28 }, (_, i) =>
      tx({ date: `2026-02-${String(i + 1).padStart(2, '0')}`, categoryId: ['food', 'cafe', 'rent'][i % 3] }),
    );
    expect(facts(daily, { today: '2026-02-28' })!.character).toBe('balance');
    expect(facts(daily, { today: '2026-02-28', income: 900000 })!.character).toBe('keeper');
  });
});
