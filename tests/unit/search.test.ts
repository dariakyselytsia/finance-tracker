import { describe, expect, it } from 'vitest';
import { normalize, search, summarize, type SearchLine } from '../../src/data/search';
import type { Transaction } from '../../src/data/transactions';

let n = 0;
const tx = (over: Partial<Transaction>): Transaction => ({
  id: `t${++n}`,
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

const line = (over: Partial<SearchLine>): SearchLine => ({
  key: `l${++n}`,
  name: 'Пиво Żywiec',
  total: 499,
  date: '2026-12-06',
  store: 'Biedronka',
  owner: 'her',
  shared: false,
  categoryId: 'groceries',
  receiptId: 'r1',
  txId: null,
  ...over,
});

const names: Record<string, string> = { groceries: 'Продукти', cafe: 'Кафе', salary: 'Зарплата' };
const nameOf = (_: string, id: string) => names[id] ?? id;

describe('normalize', () => {
  it('drops case and Polish marks', () => {
    expect(normalize('Żywiec Łódź Kraków')).toBe('zywiec lodz krakow');
  });
});

describe('search', () => {
  it('finds products by name without Polish marks, and every word must match', () => {
    const lines = [line({}), line({ name: 'Пиво Tyskie', store: 'Lidl' })];
    expect(search('zywiec', [], lines, nameOf).map((h) => h.title)).toEqual(['Пиво Żywiec']);
    expect(search('пиво lidl', [], lines, nameOf).map((h) => h.title)).toEqual(['Пиво Tyskie']);
  });

  it('finds Transactions by note, Category and amount, newest first', () => {
    const txs = [
      tx({ note: 'кава з Олею', categoryId: 'cafe', amount: 1250, date: '2026-11-02' }),
      tx({ note: 'обід', categoryId: 'cafe', amount: 8450, date: '2026-12-01' }),
    ];
    expect(search('кафе', txs, [], nameOf).map((h) => h.title)).toEqual(['обід', 'кава з Олею']);
    expect(search('84', txs, [], nameOf).map((h) => h.title)).toEqual(['обід']);
    expect(search('12,50', txs, [], nameOf).map((h) => h.title)).toEqual(['кава з Олею']);
    expect(search('12,5', txs, [], nameOf).map((h) => h.title)).toEqual(['кава з Олею']);
  });

  it("doesn't count a product again when its Receipt's Expense is found", () => {
    const txs = [tx({ note: 'Biedronka', receiptId: 'r1', amount: 2000 })];
    const hits = search('biedronka', txs, [line({})], nameOf);
    expect(hits.map((h) => [h.title, h.product])).toEqual([['Biedronka', false]]);
  });

  it('shows a product on a manual Expense only with its Expense, in its Category', () => {
    const t = tx({ note: 'закупи', categoryId: 'cafe' });
    const onExpense = line({ receiptId: null, txId: t.id, categoryId: '' });
    expect(search('пиво', [t], [onExpense], nameOf)[0]).toMatchObject({ categoryId: 'cafe', tx: t, product: true });
    expect(search('пиво', [], [onExpense], nameOf)).toEqual([]);
  });

  it('finds nothing for an empty query', () => {
    expect(search('  ', [tx({})], [line({})], nameOf)).toEqual([]);
  });
});

describe('summarize', () => {
  it('adds up per month and in all, with how often, mine and shared, and the usual Store', () => {
    const hits = search(
      'пиво',
      [],
      [
        line({ date: '2026-12-20', total: 500, shared: true }),
        line({ date: '2026-12-10', total: 700, store: 'Lidl' }),
        line({ date: '2026-11-30', total: 300 }),
      ],
      nameOf,
    );
    const s = summarize(hits);
    expect([s.spent, s.count, s.average, s.everyDays]).toEqual([1500, 3, 500, 10]);
    expect(s.split).toEqual({ mine: 1000, shared: 500 });
    expect(s.topStore).toEqual({ name: 'Biedronka', count: 2 });
    expect(s.months.map((m) => [m.month, m.spent, m.hits.length])).toEqual([
      ['2026-12', 1200, 2],
      ['2026-11', 300, 1],
    ]);
  });

  it('keeps income out of what was spent', () => {
    const s = summarize(
      search(
        'зарплата',
        [tx({ kind: 'income', categoryId: 'salary', amount: 900000 }), tx({ note: 'зарплата Олі подарунок' })],
        [],
        nameOf,
      ),
    );
    expect([s.spent, s.income, s.count]).toEqual([1000, 900000, 1]);
    expect([s.everyDays, s.split, s.topStore]).toEqual([null, null, null]);
  });
});
