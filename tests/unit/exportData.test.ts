import { describe, expect, it } from 'vitest';
import type { Category } from '../../src/data/categories';
import { parseCsv, toCsv } from '../../src/data/csv';
import {
  backupJson,
  exportSheets,
  rowsFromBackup,
  rowsFromOwnTable,
  type ExportData,
  type ExportProduct,
} from '../../src/data/exportData';
import type { Transaction } from '../../src/data/transactions';

const cat = (ledger: Category['ledger'], id: string, name: string, kind: Category['kind'] = 'expense'): Category => ({
  id,
  ledger,
  name,
  kind,
  archived: false,
  isOther: id.startsWith('other-'),
  order: 1,
});

const categories: Category[] = [
  cat('her', 'groceries', 'Продукти'),
  cat('her', 'taxes', 'Податки'),
  cat('her', 'other-expense', 'Інше'),
  cat('her', 'salary', 'Зарплата', 'income'),
  cat('her', 'other-income', 'Інше', 'income'),
  cat('shared', 'groceries', 'Продукти'),
  cat('shared', 'home', 'Дім'),
  cat('shared', 'other-expense', 'Інше'),
];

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

const product = (over: Partial<ExportProduct>): ExportProduct => ({
  date: '2026-12-06',
  store: 'Biedronka',
  name: 'Молоко',
  rawName: 'MLEKO 3,2%',
  qty: 2,
  qtyUnit: 'pcs',
  packAmount: 1,
  packUnit: 'l',
  total: 898,
  comparablePrice: 449,
  comparableUnit: 'l',
  owner: 'her',
  ledger: 'her',
  categoryId: 'groceries',
  split: 'none',
  deposit: false,
  receiptId: 'r1',
  transactionId: null,
  ...over,
});

const data: ExportData = {
  transactions: [
    tx({ note: 'обід', amount: 4550, date: '2026-12-20', categoryId: 'home', shared: true, split: 'half' }),
    tx({ kind: 'income', categoryId: 'salary', amount: 900000, date: '2026-12-10', note: 'грудень' }),
    tx({ categoryId: 'taxes', tag: 'ZUS', amount: 165000, date: '2026-12-05' }),
    tx({ note: 'Lidl', owner: 'his', shared: true, amount: 2300, date: '2026-12-04' }),
    tx({
      amount: 10000,
      date: '2026-12-03',
      note: 'Ryanair',
      original: { currency: 'EUR', amount: 2300, rate: 4.347826 },
    }),
    tx({ date: '2026-11-30', note: 'листопад' }),
  ],
  products: [product({}), product({ date: '2026-11-02', name: 'Хліб' })],
  receipts: [],
  debts: [],
  deposits: [],
  shopping: [],
};

describe('exportSheets', () => {
  it('makes four sheets, only of the chosen days, in readable words', () => {
    const sheets = exportSheets(data, categories, '2026-12-01', '2026-12-31');
    expect(sheets.map((s) => [s.name, s.rows.length])).toEqual([
      ['Транзакції', 5],
      ['Продукти', 1],
      ['Борги', 0],
      ['Кауції', 0],
    ]);
    const [shared] = sheets[0].rows;
    expect(shared).toEqual([
      '2026-12-20',
      'витрата',
      45.5,
      'Дім',
      'спільний',
      '♡',
      '50/50',
      'обід',
      null,
      null,
      null,
      null,
      null,
    ]);
    expect(sheets[1].rows[0]).toEqual([
      '2026-12-06',
      'Biedronka',
      'Молоко',
      'MLEKO 3,2%',
      2,
      'шт',
      '1 л',
      8.98,
      4.49,
      'л',
      'Продукти',
      'особистий',
      '♡',
      null,
      'Чек',
    ]);
  });
});

describe('import of our own export', () => {
  const sheet = exportSheets(data, categories, null, null)[0];
  const table = [
    sheet.columns.map((c) => c.header),
    ...sheet.rows.map((r) => r.map((c) => (c === null ? '' : String(c)))),
  ];

  it('reads back Transactions, leaving out what the other person paid', () => {
    const got = rowsFromOwnTable(table, 'her', categories)!;
    expect(got.theirs).toBe(1);
    expect(got.rows.map((r) => [r.kind, r.date, r.amount, r.ledger, r.split, r.categoryId, r.merchant, r.tag])).toEqual(
      [
        ['expense', '2026-12-20', 4550, 'shared', 'half', 'home', 'обід', ''],
        ['income', '2026-12-10', 900000, 'her', 'none', 'salary', 'грудень', ''],
        ['expense', '2026-12-05', 165000, 'her', 'none', 'taxes', '', 'ZUS'],
        ['expense', '2026-12-03', 10000, 'her', 'none', 'groceries', 'Ryanair', ''],
        ['expense', '2026-11-30', 1000, 'her', 'none', 'groceries', 'листопад', ''],
      ],
    );
    expect(got.rows[3].original).toEqual({ currency: 'EUR', amount: 2300, rate: 4.347826 });
  });

  it('reads the same through CSV, decimal commas and all', () => {
    const csv = toCsv(table[0], sheet.rows);
    expect(rowsFromOwnTable(parseCsv(csv), 'her', categories)!.rows.map((r) => r.amount)).toEqual([
      4550, 900000, 165000, 10000, 1000,
    ]);
  });

  it('puts an unknown Category in Other, and knows a table that is not ours', () => {
    const renamed = table.map((r, i) => (i === 1 ? r.map((c, j) => (j === 3 ? 'Ремонт' : c)) : r));
    expect(rowsFromOwnTable(renamed, 'her', categories)!.rows[0].categoryId).toBe('other-expense');
    expect(rowsFromOwnTable([['Date', 'Amount', 'Payee']], 'her', categories)).toBeNull();
  });
});

describe('backup', () => {
  it('reads its own Transactions back, by Category id or old name', () => {
    const json = backupJson(data, categories, 'her', new Date('2026-12-24T10:00:00Z'));
    const got = rowsFromBackup(json, 'her', categories)!;
    expect(got.theirs).toBe(1);
    expect(got.rows).toHaveLength(5);
    expect(got.rows[2]).toMatchObject({ categoryId: 'taxes', tag: 'ZUS', amount: 165000 });

    // A Category deleted since: found by the name the backup remembers, here none, so Other.
    const changed = json.replace('"categoryId": "home"', '"categoryId": "gone"');
    expect(rowsFromBackup(changed, 'her', categories)!.rows[0].categoryId).toBe('other-expense');
  });

  it('refuses other JSON', () => {
    expect(rowsFromBackup('{"a":1}', 'her', categories)).toBeNull();
    expect(rowsFromBackup('не json', 'her', categories)).toBeNull();
  });
});
