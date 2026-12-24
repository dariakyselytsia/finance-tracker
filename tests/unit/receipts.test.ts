import { describe, expect, it } from 'vitest';
import type { Category } from '../../src/data/categories';
import {
  commonWhose,
  comparablePrice,
  draftFromModel,
  groupSameProducts,
  linesTotal,
  moveLine,
  planReceiptSave,
  planSharedRegroup,
  priceLooksWrong,
  receiptDeposits,
  receiptExpenses,
  setAllWhose,
  setDeposit,
  type ReceiptLineDraft,
} from '../../src/data/receipts';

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
  cat('her', 'beauty'),
  cat('her', 'old', { archived: true }),
  cat('her', 'other-expense'),
  cat('shared', 'groceries'),
  cat('shared', 'household'),
  cat('shared', 'other-expense'),
];

const line = (over: Partial<ReceiptLineDraft>): ReceiptLineDraft => ({
  key: 'k',
  id: null,
  rawName: 'X',
  nameUk: 'x',
  namePl: 'x',
  qty: 1,
  qtyUnit: 'pcs',
  packAmount: null,
  packUnit: null,
  total: 1000,
  unitPrice: null,
  discount: 0,
  deposit: false,
  ledger: 'her',
  split: 'none',
  categoryId: 'groceries',
  ...over,
});

describe('draftFromModel', () => {
  it('converts złoty to grosze and keeps known Categories', () => {
    const d = draftFromModel(
      {
        store: ' Biedronka ',
        date: '2026-12-06',
        total: 12.49,
        lines: [
          {
            rawName: 'MLEKO LAC 3,2% 1L',
            nameUk: 'Молоко',
            namePl: 'Mleko',
            qty: 2,
            qtyUnit: 'pcs',
            packAmount: 1,
            packUnit: 'l',
            total: 7.98,
            categoryId: 'groceries',
          },
        ],
      },
      'her',
      categories,
    );
    expect(d.store).toBe('Biedronka');
    expect(d.total).toBe(1249);
    expect(d.lines[0]).toMatchObject({
      nameUk: 'молоко',
      namePl: 'mleko',
      qty: 2,
      packAmount: 1,
      packUnit: 'l',
      total: 798,
      categoryId: 'groceries',
      ledger: 'her',
    });
  });

  it('sends unknown, archived or other-Ledger Categories to Other', () => {
    const d = draftFromModel(
      { lines: [{ categoryId: 'nope' }, { categoryId: 'old' }, { categoryId: 'household' }] },
      'her',
      categories,
    );
    expect(d.lines.map((l) => l.categoryId)).toEqual(['other-expense', 'other-expense', 'other-expense']);
  });

  it('defaults bad dates to today and bad numbers to safe values', () => {
    const d = draftFromModel(
      { date: '31.12.2026', total: 'abc', lines: [{ qty: -2, total: -5, qtyUnit: 'box' }] },
      'her',
      categories,
    );
    expect(d.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(d.total).toBe(0);
    expect(d.lines[0]).toMatchObject({ qty: 1, total: 0, qtyUnit: 'pcs', packAmount: null, packUnit: null });
  });

  it('drops a pack size on weighed goods', () => {
    const d = draftFromModel(
      { lines: [{ qty: 0.734, qtyUnit: 'kg', packAmount: 1, packUnit: 'kg', total: 4.39 }] },
      'her',
      categories,
    );
    expect(d.lines[0]).toMatchObject({ qtyUnit: 'kg', packAmount: null, packUnit: null });
  });
});

describe('comparablePrice', () => {
  it('compares packs per litre', () => {
    expect(comparablePrice(line({ qty: 2, packAmount: 1, packUnit: 'l', total: 798 }))).toEqual({
      price: 399,
      unit: 'l',
    });
    expect(comparablePrice(line({ qty: 1, packAmount: 500, packUnit: 'ml', total: 250 }))).toEqual({
      price: 500,
      unit: 'l',
    });
  });

  it('compares grams per kilogram', () => {
    expect(comparablePrice(line({ qty: 1, packAmount: 200, packUnit: 'g', total: 599 }))).toEqual({
      price: 2995,
      unit: 'kg',
    });
  });

  it('uses the weight of weighed goods', () => {
    expect(comparablePrice(line({ qty: 0.5, qtyUnit: 'kg', total: 300 }))).toEqual({ price: 600, unit: 'kg' });
  });

  it('counts pieces in a pack, or the pieces bought', () => {
    expect(comparablePrice(line({ qty: 1, packAmount: 10, packUnit: 'pcs', total: 1290 }))).toEqual({
      price: 129,
      unit: 'pcs',
    });
    expect(comparablePrice(line({ qty: 3, total: 600 }))).toEqual({ price: 200, unit: 'pcs' });
  });
});

describe('receiptExpenses', () => {
  it('makes one Expense per Ledger + Category, dropping empty ones', () => {
    const lines = [
      line({ total: 8000 }),
      line({ total: 500 }),
      line({ categoryId: 'beauty', total: 3000 }),
      line({ ledger: 'shared', categoryId: 'groceries', total: 1200 }),
      line({ categoryId: 'other-expense', total: 0 }),
    ];
    expect(receiptExpenses(lines)).toEqual([
      { ledger: 'her', categoryId: 'groceries', amount: 8500 },
      { ledger: 'her', categoryId: 'beauty', amount: 3000 },
      { ledger: 'shared', categoryId: 'groceries', amount: 1200 },
    ]);
    expect(linesTotal(lines)).toBe(12700);
  });
});

describe('moveLine', () => {
  it('keeps a Category the other Ledger also has', () => {
    expect(moveLine(line({ categoryId: 'groceries' }), 'shared', categories)).toMatchObject({
      ledger: 'shared',
      categoryId: 'groceries',
    });
  });

  it('falls back to Other otherwise', () => {
    expect(moveLine(line({ categoryId: 'beauty' }), 'shared', categories)).toMatchObject({
      ledger: 'shared',
      categoryId: 'other-expense',
    });
  });
});

describe('deposits', () => {
  it('are read from the model flag or from the printed name', () => {
    const d = draftFromModel(
      {
        lines: [
          { rawName: 'WODA 1,5L', categoryId: 'groceries', total: 2.49 },
          { rawName: 'Opakowanie zwrotne', isDeposit: true, total: 0.5 },
          { rawName: 'KAUCJA BUT. PET', total: 0.5 },
          { rawName: 'TARA ZASTAWNA', total: 0.5 },
        ],
      },
      'her',
      categories,
    );
    expect(d.lines.map((l) => [l.deposit, l.categoryId])).toEqual([
      [false, 'groceries'],
      [true, ''],
      [true, ''],
      [true, ''],
    ]);
  });

  it('become one Deposit per Ledger and stay out of Expenses', () => {
    const lines = [
      line({ total: 249 }),
      line({ deposit: true, categoryId: '', total: 50 }),
      line({ deposit: true, categoryId: '', total: 50 }),
      line({ deposit: true, categoryId: '', ledger: 'shared', total: 100 }),
    ];
    expect(receiptExpenses(lines)).toEqual([{ ledger: 'her', categoryId: 'groceries', amount: 249 }]);
    expect(receiptDeposits(lines)).toEqual([
      { ledger: 'her', amount: 100 },
      { ledger: 'shared', amount: 100 },
    ]);
    expect(linesTotal(lines)).toBe(449);
  });

  it('keep no Category when moved, and get Other when un-marked', () => {
    const dep = line({ deposit: true, categoryId: '' });
    expect(moveLine(dep, 'shared', categories)).toMatchObject({ ledger: 'shared', categoryId: '' });
    expect(setDeposit(dep, false)).toMatchObject({ deposit: false, categoryId: 'other-expense' });
  });
});

describe('priceLooksWrong', () => {
  it('accepts lines that add up, with discounts and weighed goods', () => {
    expect(priceLooksWrong(line({ qty: 2, unitPrice: 399, total: 798 }))).toBe(false);
    expect(priceLooksWrong(line({ qty: 1, unitPrice: 799, discount: 200, total: 599 }))).toBe(false);
    expect(priceLooksWrong(line({ qty: 0.734, unitPrice: 599, total: 440 }))).toBe(false);
    expect(priceLooksWrong(line({ unitPrice: null, total: 1 }))).toBe(false);
  });

  it('flags a misread digit', () => {
    expect(priceLooksWrong(line({ qty: 1, unitPrice: 900, total: 400 }))).toBe(true);
  });
});

describe('planReceiptSave', () => {
  const draft = (lines: ReceiptLineDraft[], store = 'Lidl') => ({ store, date: '2026-12-06', total: 0, lines });

  it('creates everything for a new Receipt', () => {
    const plan = planReceiptSave(
      draft([line({ total: 500 }), line({ deposit: true, categoryId: '', total: 50 })]),
      null,
    );
    expect(plan).toEqual({
      lineIdsToDelete: [],
      transactionIdsToDelete: [],
      transactionsToCreate: [{ ledger: 'her', categoryId: 'groceries', amount: 500, note: 'Lidl' }],
      depositIdsToDelete: [],
      depositsToCreate: [{ ledger: 'her', amount: 50 }],
    });
  });

  const saved = {
    id: 'r',
    store: 'Lidl',
    lineIds: ['a', 'b', 'c'],
    transactions: [
      { id: 't1', ledger: 'her' as const, categoryId: 'groceries', note: 'на свято' },
      { id: 't2', ledger: 'her' as const, categoryId: 'beauty', note: 'Lidl' },
    ],
    deposits: [
      { id: 'd1', ledger: 'her' as const, amount: 50 },
      { id: 'd2', ledger: 'shared' as const, amount: 100 },
    ],
    debt: null,
  };

  it('re-creates Expenses, keeping changed notes and following the Store otherwise', () => {
    const plan = planReceiptSave(
      draft(
        [
          line({ id: 'a', total: 700 }),
          line({ id: 'b', categoryId: 'beauty', total: 300 }),
          line({ id: 'c', deposit: true, categoryId: '', total: 50 }),
        ],
        'Lidl Polska',
      ),
      saved,
    );
    expect(plan.transactionIdsToDelete).toEqual(['t1', 't2']);
    expect(plan.transactionsToCreate).toEqual([
      { ledger: 'her', categoryId: 'groceries', amount: 700, note: 'на свято' },
      { ledger: 'her', categoryId: 'beauty', amount: 300, note: 'Lidl Polska' },
    ]);
  });

  it('keeps unchanged Deposits, so a returned one stays returned', () => {
    const plan = planReceiptSave(
      draft([
        line({ id: 'c', deposit: true, categoryId: '', total: 50 }),
        line({ deposit: true, ledger: 'shared', categoryId: '', total: 150 }),
      ]),
      saved,
    );
    expect(plan.depositIdsToDelete).toEqual(['d2']);
    expect(plan.depositsToCreate).toEqual([{ ledger: 'shared', amount: 150 }]);
  });

  it('deletes lines that were removed', () => {
    const plan = planReceiptSave(draft([line({ id: 'a' }), line({ id: null })]), saved);
    expect(plan.lineIdsToDelete).toEqual(['b', 'c']);
  });
});

describe('moveLine and Splits', () => {
  it('drops the Split when a line goes personal', () => {
    expect(moveLine(line({ ledger: 'shared', split: 'half' }), 'her', categories)).toMatchObject({
      ledger: 'her',
      split: 'none',
    });
  });
});

describe('groupSameProducts', () => {
  it('adds up the same product with the same pack, Ledger and Split', () => {
    const lines = [
      line({ key: 'a', nameUk: 'пиво', qty: 2, packAmount: 0.4, packUnit: 'l', total: 897 }),
      line({ key: 'b', nameUk: 'сосиски', packAmount: 700, packUnit: 'g', total: 648 }),
      line({ key: 'c', nameUk: 'Пиво', qty: 2, packAmount: 0.4, packUnit: 'l', total: 897 }),
      line({ key: 'd', nameUk: 'сосиски', packAmount: 700, packUnit: 'g', total: 649 }),
      line({ key: 'e', nameUk: 'пиво', qty: 2, packAmount: 0.4, packUnit: 'l', total: 1122, ledger: 'shared' }),
      line({ key: 'f', nameUk: 'пиво', qty: 1, packAmount: 0.5, packUnit: 'l', total: 429 }),
    ];
    expect(groupSameProducts(lines).map((l) => [l.key, l.qty, l.total])).toEqual([
      ['a', 4, 1794],
      ['b', 2, 1297],
      ['e', 2, 1122],
      ['f', 1, 429],
    ]);
  });
});

describe('planSharedRegroup', () => {
  const shared = (id: string, categoryId: string, total: number) =>
    line({ key: id, id, ledger: 'shared', categoryId, total });
  const mine = line({ key: 'p', id: 'p', categoryId: 'other-expense', total: 700 });
  const expenses = [
    { id: 't-other', ledger: 'shared' as const, categoryId: 'other-expense' },
    { id: 't-food', ledger: 'shared' as const, categoryId: 'groceries' },
    { id: 't-mine', ledger: 'her' as const, categoryId: 'other-expense' },
  ];
  const before = [
    shared('a', 'other-expense', 1500),
    shared('b', 'other-expense', 300),
    shared('c', 'groceries', 900),
    mine,
  ];
  const move = (id: string, categoryId: string) => before.map((l) => (l.id === id ? { ...l, categoryId } : l));

  it('moves the amount from the old Category to a new one', () => {
    expect(planSharedRegroup(before, move('a', 'household'), expenses)).toEqual({
      update: [{ id: 't-other', categoryId: 'other-expense', amount: 300 }],
      create: [{ categoryId: 'household', amount: 1500 }],
      remove: [],
    });
  });

  it('adds to a Category the Receipt already has', () => {
    expect(planSharedRegroup(before, move('a', 'groceries'), expenses)).toEqual({
      update: [
        { id: 't-food', categoryId: 'groceries', amount: 2400 },
        { id: 't-other', categoryId: 'other-expense', amount: 300 },
      ],
      create: [],
      remove: [],
    });
  });

  it('lets an emptied Expense take over the new Category, keeping its note', () => {
    const only = [shared('a', 'other-expense', 1500), shared('c', 'groceries', 900)];
    const after = only.map((l) => (l.id === 'a' ? { ...l, categoryId: 'household' } : l));
    expect(planSharedRegroup(only, after, expenses)).toEqual({
      update: [{ id: 't-other', categoryId: 'household', amount: 1500 }],
      create: [],
      remove: [],
    });
  });

  it('removes an Expense whose lines all joined another one', () => {
    const only = [shared('a', 'other-expense', 1500), shared('c', 'groceries', 900)];
    const after = only.map((l) => (l.id === 'a' ? { ...l, categoryId: 'groceries' } : l));
    expect(planSharedRegroup(only, after, expenses)).toEqual({
      update: [{ id: 't-food', categoryId: 'groceries', amount: 2400 }],
      create: [],
      remove: ['t-other'],
    });
  });

  it('changes nothing when no Category moved', () => {
    expect(planSharedRegroup(before, before, expenses)).toEqual({ update: [], create: [], remove: [] });
  });
});

describe('setAllWhose', () => {
  const lines = [
    line({ key: 'a', categoryId: 'groceries' }),
    line({ key: 'b', categoryId: 'household', ledger: 'shared', split: 'all' }),
    line({ key: 'c', deposit: true, categoryId: '' }),
  ];

  it('sets every line, the ones changed by hand too; a Deposit only follows to the Ledger', () => {
    const half = setAllWhose(lines, 'half', 'her', categories);
    expect(half.map((l) => [l.ledger, l.split, l.categoryId])).toEqual([
      ['shared', 'half', 'groceries'],
      ['shared', 'half', 'household'],
      ['shared', 'none', ''],
    ]);
    expect(commonWhose(half)).toBe('half');
  });

  it('brings them all back to the person scanning, Other where her Ledger lacks the Category', () => {
    const mine = setAllWhose(setAllWhose(lines, 'all', 'her', categories), 'mine', 'her', categories);
    expect(mine.map((l) => [l.ledger, l.split, l.categoryId])).toEqual([
      ['her', 'none', 'groceries'],
      ['her', 'none', 'other-expense'],
      ['her', 'none', ''],
    ]);
    expect(commonWhose(mine)).toBe('mine');
  });

  it('has no common Whose when lines differ', () => {
    expect(commonWhose(lines)).toBeNull();
  });
});
