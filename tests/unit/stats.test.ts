import { describe, expect, it } from 'vitest';
import type { Debt } from '../../src/data/debts';
import type { PricePoint } from '../../src/data/prices';
import {
  dailyExpenses,
  daysIn,
  debtTimeline,
  forecast,
  pace,
  priceChanges,
  priceIndex,
  recurringPayments,
  sharedContribution,
  topProducts,
  weekdayAverages,
  windowDays,
} from '../../src/data/stats';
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
  date: '2026-10-10',
  status: 'open',
  writtenOff: 0,
  repaidOn: null,
  writtenOffOn: null,
  createdBy: 'her',
  linked: true,
  pending: false,
  ...over,
});

const point = (name: string, date: string, price: number, total = price): PricePoint => ({
  key: String(++n),
  name,
  store: 'Lidl',
  date,
  price,
  unit: 'kg',
  qty: 1,
  qtyUnit: 'pcs',
  packAmount: 1,
  packUnit: 'kg',
  total,
});

describe('days', () => {
  it('counts the days of a month, leap years too', () => {
    expect([daysIn('2026-02'), daysIn('2028-02'), daysIn('2026-12')]).toEqual([28, 29, 31]);
  });

  it('adds expenses up per day, income left out', () => {
    const days = dailyExpenses(
      [tx({ date: '2026-02-01', amount: 300 }), tx({ date: '2026-02-01' }), tx({ date: '2026-02-28', kind: 'income' })],
      '2026-02',
    );
    expect(days).toHaveLength(28);
    expect([days[0], days[27]]).toEqual([1300, 0]);
  });

  it("spans the window's days up to today", () => {
    expect(windowDays(['2026-11', '2026-12'], '2026-12-11')).toEqual(['2026-11-01', '2026-12-11']);
    expect(windowDays(['2026-10', '2026-11'], '2026-12-11')).toEqual(['2026-10-01', '2026-11-30']);
  });
});

describe('pace', () => {
  const months = ['2026-09', '2026-10', '2026-11', '2026-12'];
  const txs = [
    tx({ date: '2026-09-01', amount: 900 }),
    tx({ date: '2026-10-01', amount: 300 }),
    tx({ date: '2026-11-30', amount: 600 }),
    tx({ date: '2026-12-02', amount: 500 }),
  ];

  it('runs the month day by day up to today, beside the average of three months before', () => {
    const p = pace(txs, months, 3, '2026-12-03');
    expect(p.now.slice(0, 4)).toEqual([0, 500, 500, null]);
    expect(p.usual?.[0]).toBe(400); // (900 + 300 + 0) / 3
    expect(p.usual?.[29]).toBe(600); // November's 600 lands on the 30th
    expect(p.usual?.[30]).toBe(600); // November has no 31st: it keeps its total
    expect(p.usualMonths).toBe(3);
  });

  it('has no usual month at the start of the history', () => {
    expect(pace(txs, months, 0, '2026-12-03').usual).toBeNull();
  });
});

describe('forecast', () => {
  const months = ['2026-11', '2026-12'];

  it("adds what the usual month spends on the days left, so the 1st's rent isn't repeated", () => {
    const txs = [
      tx({ date: '2026-11-01', amount: 2000 }),
      tx({ date: '2026-11-20', amount: 300 }),
      tx({ date: '2026-12-01', amount: 2000 }),
      tx({ date: '2026-12-05', amount: 100 }),
    ];
    const f = forecast(pace(txs, months, 1, '2026-12-10'))!;
    expect(f.end).toBe(2400); // 2100 spent + November's 300 after the 10th
    expect(f.usualEnd).toBe(2300);
    expect(f.line.slice(8, 11)).toEqual([null, 2100, 2100]);
    expect(f.line[19]).toBe(2400);
  });

  it('goes by the daily average so far with no usual month', () => {
    const f = forecast(pace([tx({ date: '2026-12-02', amount: 1000 })], ['2026-12'], 0, '2026-12-10'))!;
    expect(f.end).toBe(3100); // 1000 over 10 days, for 31
    expect(f.usualEnd).toBeNull();
  });

  it('waits for the 5th, and has nothing to say about a finished month', () => {
    const txs = [tx({ date: '2026-11-03' }), tx({ date: '2026-12-01' })];
    expect(forecast(pace(txs, months, 1, '2026-12-04'))).toBeNull();
    expect(forecast(pace(txs, months, 1, '2026-12-05'))).not.toBeNull();
    expect(forecast(pace(txs, months, 0, '2026-12-05'))).toBeNull();
  });
});

describe('weekdayAverages', () => {
  it('averages each weekday over how often it came, Monday first', () => {
    // 2026-12-07 is a Monday; two Mondays in the period.
    const week = weekdayAverages(
      [tx({ date: '2026-12-07', amount: 400 }), tx({ date: '2026-12-14', amount: 200 }), tx({ date: '2026-12-08' })],
      '2026-12-07',
      '2026-12-14',
    );
    expect(week[0]).toEqual({ total: 600, days: 2, average: 300 });
    expect(week[1]).toEqual({ total: 1000, days: 1, average: 1000 });
    expect(week[6].days).toBe(1);
  });
});

describe('recurringPayments', () => {
  const months = ['2026-08', '2026-09', '2026-10', '2026-11', '2026-12'];

  it('finds a payment back every month for about the same amount', () => {
    const txs = ['08', '09', '10', '11'].map((m, i) =>
      tx({ date: `2026-${m}-05`, amount: 4300 + i * 100, categoryId: 'subscriptions', note: `Netflix ${m}` }),
    );
    expect(recurringPayments(txs, months)).toEqual([
      {
        key: 'her/subscriptions/netflix',
        ledger: 'her',
        categoryId: 'subscriptions',
        note: 'Netflix 11',
        amount: 4450,
        months: 4,
        last: '2026-11-05',
      },
    ]);
  });

  it('leaves out shopping, things that stopped, and amounts all over the place', () => {
    const groceries = months.flatMap((m) => [1, 2, 3].map((d) => tx({ date: `${m}-0${d}`, amount: 1000 * d })));
    const stopped = ['08', '09', '10'].map((m) => tx({ date: `2026-${m}-01`, note: 'gym' }));
    const wild = months.map((m, i) => tx({ date: `${m}-20`, note: 'taxi', amount: 1000 * (i + 1) }));
    const receipt = months.map((m) => tx({ date: `${m}-21`, note: 'Lidl', receiptId: 'r' }));
    const shopping = months.map((m, i) => tx({ date: `${m}-22`, amount: [1000, 1150, 900, 1100, 950][i] }));
    expect(recurringPayments([...groceries, ...stopped, ...wild, ...receipt, ...shopping], months)).toEqual([]);
  });

  it('takes a payment without a note when its amount barely moves', () => {
    const rent = months.map((m) => tx({ date: `${m}-01`, amount: 160000, categoryId: 'home' }));
    expect(recurringPayments(rent, months).map((r) => [r.note, r.amount, r.months])).toEqual([['', 160000, 5]]);
  });
});

describe('debtTimeline', () => {
  it('shows what each owed at the end of each month, until repaid or written off', () => {
    const debts = [
      debt({ date: '2026-10-10', amount: 5000, status: 'repaid', repaidOn: '2026-11-15' }),
      debt({
        debtor: 'her',
        creditor: 'his',
        date: '2026-11-02',
        amount: 3000,
        writtenOff: 1000,
        writtenOffOn: '2026-12-01',
      }),
    ];
    expect(debtTimeline(debts, ['2026-10', '2026-11', '2026-12'])).toEqual([
      { her: 0, his: 5000 },
      { her: 3000, his: 0 },
      { her: 2000, his: 0 },
    ]);
  });
});

describe('sharedContribution', () => {
  it('adds up what each paid for the shared Ledger each month, moved by the Debts settled in it', () => {
    const txs = [
      tx({ shared: true, split: 'half', amount: 10000, date: '2026-11-03' }),
      tx({ owner: 'his', shared: true, amount: 4000, date: '2026-12-01' }),
      tx({ amount: 9999, date: '2026-12-01' }), // personal: not counted
    ];
    const debts = [
      debt({ amount: 5000, status: 'repaid', repaidOn: '2026-12-05' }),
      debt({ amount: 700, linked: false, status: 'repaid', repaidOn: '2026-12-05' }), // a loan, not shared spending
    ];
    expect(sharedContribution(txs, debts, ['2026-11', '2026-12'])).toEqual([
      { her: 10000, his: 0 },
      { her: -5000, his: 9000 },
    ]);
  });
});

describe('prices over time', () => {
  const points = [
    point('Молоко', '2026-06-03', 400, 400),
    point('молоко', '2026-12-03', 440, 440),
    point('Сир', '2026-06-03', 3000, 3000),
    point('Сир', '2026-12-04', 2700, 2700),
    point('Хліб', '2026-12-04', 500, 500),
  ];

  it('spends per product, case aside, biggest first', () => {
    expect(topProducts(points, '2026-01-01').map((p) => [p.name, p.total, p.count])).toEqual([
      ['Сир', 5700, 2],
      ['Молоко', 840, 2],
      ['Хліб', 500, 1],
    ]);
    expect(topProducts(points, '2026-12-01').map((p) => p.name)).toEqual(['Сир', 'Хліб', 'молоко']);
  });

  it('compares each product with its first purchase', () => {
    expect(priceChanges(points).map((c) => [c.name, c.change])).toEqual([
      ['Молоко', 10],
      ['Сир', -10],
    ]);
  });

  it('weights the change by what went on each product; a new product waits', () => {
    // Milk +10% weighted 840, cheese −10% weighted 5700: (1.1·840 + 0.9·5700) / 6540 − 1 ≈ −7.4%
    expect(priceIndex(points, ['2026-06', '2026-11', '2026-12'])).toEqual([null, null, -7.4]);
  });
});
