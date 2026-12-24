import { describe, expect, it } from 'vitest';
import { duplicateRange, findDuplicates, moveRow, rowsFromModel, withRate, type BankRow } from '../../src/data/bank';
import type { Category } from '../../src/data/categories';

const cat = (ledger: Category['ledger'], id: string, over: Partial<Category> = {}): Category => ({
  id,
  ledger,
  name: id,
  kind: 'expense',
  archived: false,
  isOther: id.startsWith('other-'),
  order: 1,
  ...over,
});

const categories: Category[] = [
  cat('her', 'groceries'),
  cat('her', 'transport'),
  cat('her', 'old', { archived: true }),
  cat('her', 'other-expense'),
  cat('shared', 'groceries'),
  cat('shared', 'other-expense'),
];

const row = (over: Partial<BankRow>): BankRow => ({
  key: 'k',
  include: true,
  kind: 'expense',
  date: '2026-12-06',
  amount: 4599,
  merchant: 'Biedronka',
  ledger: 'her',
  split: 'none',
  categoryId: 'groceries',
  foreignCurrency: null,
  original: null,
  tag: '',
  ...over,
});

describe('rowsFromModel', () => {
  it('keeps money going out, in grosze, with a known Category', () => {
    const rows = rowsFromModel(
      [
        {
          date: '2026-12-05',
          amount: 45.99,
          currency: 'PLN',
          merchant: ' Biedronka ',
          outgoing: true,
          categoryId: 'groceries',
        },
        {
          date: '2026-12-05',
          amount: 5000,
          currency: 'PLN',
          merchant: 'Pensja',
          outgoing: false,
          categoryId: 'groceries',
        },
      ],
      'her',
      categories,
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ date: '2026-12-05', amount: 4599, merchant: 'Biedronka', categoryId: 'groceries' });
    expect(rows[0].include).toBe(true);
    expect(rows[0].foreignCurrency).toBeNull();
  });

  it('takes the amount without its sign and falls back safely', () => {
    const [r] = rowsFromModel(
      [{ date: '12.05.2026', amount: '-12,50', currency: 'eur', merchant: 'X', categoryId: 'old' }],
      'her',
      categories,
    );
    expect(r.amount).toBe(1250);
    expect(r.categoryId).toBe('other-expense');
    expect(r.foreignCurrency).toBe('EUR');
    expect(r.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('drops payments without an amount and answers that are not a list', () => {
    expect(rowsFromModel([{ amount: 0, merchant: 'X' }], 'her', categories)).toEqual([]);
    expect(rowsFromModel({ payments: 1 }, 'her', categories)).toEqual([]);
  });
});

describe('moveRow', () => {
  it('keeps the Category the other Ledger has too, otherwise goes to Other', () => {
    expect(moveRow(row({}), 'shared', 'half', categories)).toMatchObject({
      ledger: 'shared',
      split: 'half',
      categoryId: 'groceries',
    });
    expect(moveRow(row({ categoryId: 'transport' }), 'shared', 'none', categories).categoryId).toBe('other-expense');
  });

  it('never splits a personal Expense', () => {
    expect(moveRow(row({ ledger: 'shared', split: 'all' }), 'her', 'all', categories).split).toBe('none');
  });
});

describe('findDuplicates', () => {
  const recorded = [{ date: '2026-12-05', amount: 4599, label: 'Biedronka' }];

  it('finds a Receipt or Expense with the same amount within a day', () => {
    const rows = [row({ key: 'a' }), row({ key: 'b', date: '2026-12-08' }), row({ key: 'c', amount: 4600 })];
    const dups = findDuplicates(rows, recorded);
    expect(dups.get('a')?.label).toBe('Biedronka');
    expect(dups.has('b')).toBe(false);
    expect(dups.has('c')).toBe(false);
  });

  it('finds the same payment twice in one import, from overlapping screenshots', () => {
    const rows = [row({ key: 'a' }), row({ key: 'b', merchant: 'biedronka' }), row({ key: 'c', merchant: 'Lidl' })];
    const dups = findDuplicates(rows, []);
    expect(dups.has('a')).toBe(false);
    expect(dups.has('b')).toBe(true);
    expect(dups.has('c')).toBe(false);
  });
});

describe('duplicateRange', () => {
  it('spans every row, a day wider each side, end exclusive', () => {
    expect(duplicateRange([row({ date: '2026-12-06' }), row({ date: '2026-11-30' })])).toEqual([
      '2026-11-29',
      '2026-12-08',
    ]);
    expect(duplicateRange([])).toBeNull();
  });
});

describe('withRate', () => {
  it('converts a payment in another currency to złoty, keeping what the bank showed', () => {
    const r = withRate(row({ amount: 1000, foreignCurrency: 'EUR' }), 4.4395);
    expect(r.amount).toBe(4440);
    expect(r.original).toEqual({ currency: 'EUR', amount: 1000, rate: 4.4395 });
    expect(withRate(r, 5).amount).toBe(4440);
    expect(withRate(row({}), 5).amount).toBe(4599);
  });
});
