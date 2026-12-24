import { describe, expect, it } from 'vitest';
import type { PricePoint } from '../../src/data/prices';
import { cleanStory, factsForModel, monthPriceChanges, storyFacts, tooQuiet } from '../../src/data/story';
import type { Transaction } from '../../src/data/transactions';

let n = 0;
const tx = (over: Partial<Transaction>): Transaction => ({
  id: `t${++n}`,
  owner: 'her',
  original: null,
  kind: 'expense',
  amount: 1000,
  date: '2026-11-06',
  categoryId: 'groceries',
  shared: false,
  split: 'none',
  note: '',
  tag: '',
  receiptId: null,
  pending: false,
  ...over,
});

const point = (name: string, date: string, price: number): PricePoint => ({
  key: `p${++n}`,
  name,
  store: 'Lidl',
  date,
  price,
  unit: 'kg',
  qty: 1,
  qtyUnit: 'pcs',
  packAmount: 1,
  packUnit: 'kg',
  total: price,
});

const names: Record<string, string> = { groceries: 'Продукти', cafe: 'Кафе', salary: 'Зарплата' };
const nameOf = (_: string, id: string) => names[id] ?? id;

const txs = [
  tx({ date: '2026-09-10', amount: 30000 }),
  tx({ date: '2026-10-10', amount: 30000 }),
  tx({ date: '2026-10-12', categoryId: 'cafe', amount: 2000 }),
  // November: a Saturday dinner far above the usual café bill, and two Lidl receipts.
  tx({ id: 'dinner', date: '2026-11-07', categoryId: 'cafe', amount: 18000, note: 'вечеря' }),
  tx({ date: '2026-11-02', amount: 20000, note: 'Lidl', receiptId: 'r1' }),
  tx({ date: '2026-11-16', amount: 10000, note: 'Lidl', receiptId: 'r2' }),
  tx({ date: '2026-11-30', kind: 'income', categoryId: 'salary', amount: 800000 }),
];

describe('storyFacts', () => {
  const f = storyFacts('her', '2026-11', txs, [], [], nameOf);

  it('sums the month against the usual one, from the months there are', () => {
    expect([f.spent, f.usualSpent, f.usualMonths, f.income, f.count]).toEqual([48000, 31000, 2, 800000, 3]);
    expect(f.categories.map((c) => [c.key, c.amount, c.usual])).toEqual([
      ['her/groceries', 30000, 30000],
      ['her/cafe', 18000, 1000],
    ]);
  });

  it('finds the biggest Expenses with their usual size, the weekdays, weeks and Stores', () => {
    expect(f.expenses[1]).toMatchObject({ id: 'dinner', name: 'вечеря', category: 'Кафе', usualOne: 2000 });
    expect(f.weekdays[5]).toBe(18000); // 7 November 2026 is a Saturday
    expect(f.weeks).toEqual([38000, 0, 10000, 0, 0]);
    expect(f.stores).toEqual([{ name: 'Lidl', visits: 2, amount: 30000 }]);
  });

  it('knows when there is too little to tell', () => {
    expect(tooQuiet(f)).toBe(false);
    expect(tooQuiet(storyFacts('her', '2026-09', txs, [], [], nameOf))).toBe(true);
  });

  it('gives the model złoty and the refs it may use', () => {
    const model = JSON.parse(factsForModel(f));
    expect(model.spent).toBe(480);
    expect(model.biggestExpenses[1]).toMatchObject({ ref: 'dinner', amount: 180, usualSingleExpenseInCategory: 20 });
    expect(model.stores[0].ref).toBe('store:Lidl');
  });
});

describe('monthPriceChanges', () => {
  it("compares the month's price with the last one before it, and skips small changes", () => {
    const points = [
      point('Масло', '2026-09-01', 2800),
      point('Масло', '2026-10-20', 3000),
      point('Масло', '2026-11-05', 3600),
      point('Хліб', '2026-10-01', 1000),
      point('Хліб', '2026-11-01', 1020),
      point('Сир', '2026-11-03', 4000),
    ];
    expect(monthPriceChanges(points, '2026-11')).toEqual([
      { name: 'Масло', unit: 'kg', before: 3000, now: 3600, change: 20 },
    ]);
  });
});

describe('cleanStory', () => {
  const f = storyFacts('her', '2026-11', txs, [], [], nameOf);

  it('keeps cards that point at real facts, and drops made-up refs', () => {
    const story = cleanStory(
      {
        title: 'місяць однієї вечері',
        summary: 'Витрачено 480 zł.',
        cards: [
          { kind: 'category', title: 'Кафе', text: 'Набагато більше.', refs: ['her/cafe', 'her/nothing'] },
          { kind: 'expense', title: 'Вечеря', text: '180 zł.', refs: ['made-up'] },
          { kind: 'pattern', title: 'Lidl', text: 'Двічі.', refs: ['store:Lidl'] },
          { kind: 'tip', title: 'Порада', text: 'Плануй.', refs: [] },
          { kind: 'gossip', title: 'x', text: 'y', refs: [] },
        ],
      },
      f,
    );
    expect(story?.cards.map((c) => [c.kind, c.refs])).toEqual([
      ['category', ['her/cafe']],
      ['pattern', ['store:Lidl']],
      ['tip', []],
    ]);
  });

  it('refuses an answer without a title or summary', () => {
    expect(cleanStory({ title: '', summary: 'x', cards: [] }, f)).toBeNull();
    expect(cleanStory(null, f)).toBeNull();
  });
});
