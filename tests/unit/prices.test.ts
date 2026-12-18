import { describe, expect, it } from 'vitest';
import {
  priceHistory,
  productList,
  searchProducts,
  storesByCount,
  withTheirsToCompare,
  type PricePoint,
} from '../../src/data/prices';

let n = 0;
const point = (over: Partial<PricePoint>): PricePoint => ({
  key: `receipts/r/lines/${++n}`,
  name: 'молоко',
  store: 'Biedronka',
  date: '2026-12-01',
  price: 400,
  unit: 'l',
  qty: 1,
  qtyUnit: 'pcs',
  packAmount: 1,
  packUnit: 'l',
  total: 400,
  ...over,
});

describe('productList', () => {
  it('merges spellings, counts purchases and sorts alphabetically', () => {
    const list = productList([point({ name: 'Молоко' }), point({}), point({}), point({ name: 'банани' })]);
    expect(list).toEqual([
      { key: 'банани', name: 'банани', count: 1 },
      { key: 'молоко', name: 'молоко', count: 3 },
    ]);
  });

  it('is searched by any part of the name', () => {
    const list = productList([point({ name: 'молоко' }), point({ name: 'кокосове молоко' }), point({ name: 'сир' })]);
    expect(searchProducts(list, 'МОЛОК').map((p) => p.key)).toEqual(['кокосове молоко', 'молоко']);
    expect(searchProducts(list, '  ')).toHaveLength(3);
  });
});

describe('priceHistory', () => {
  it('sorts by date and finds the cheapest Store by latest price', () => {
    const h = priceHistory(
      [
        point({ store: 'Lidl', date: '2026-10-01', price: 350 }),
        point({ store: 'Biedronka', date: '2026-09-01', price: 300 }),
        point({ store: 'BIEDRONKA', date: '2026-11-01', price: 420 }),
        point({ store: 'Lidl', date: '2026-12-01', price: 380 }),
      ],
      'молоко',
    );
    expect(h?.points.map((p) => p.date)).toEqual(['2026-09-01', '2026-10-01', '2026-11-01', '2026-12-01']);
    expect(h?.stores).toEqual([
      { store: 'Lidl', last: 380, lastDate: '2026-12-01', lowest: 350, count: 2 },
      { store: 'Biedronka', last: 420, lastDate: '2026-11-01', lowest: 300, count: 2 },
    ]);
  });

  it('compares in the most common unit, and lists every purchase', () => {
    const h = priceHistory([point({}), point({}), point({ unit: 'pcs', price: 250 })], 'молоко');
    expect(h?.unit).toBe('l');
    expect(h?.units).toEqual(['l', 'pcs']);
    expect(h?.points).toHaveLength(2);
    expect(h?.all).toHaveLength(3);
  });

  it('compares in the unit asked for, when the product was priced in it', () => {
    const points = [point({}), point({}), point({ unit: 'pcs', price: 250, store: 'Lidl' })];
    const h = priceHistory(points, 'молоко', 'pcs');
    expect(h?.unit).toBe('pcs');
    // 1 × 1 l for 4 zł is also 4 zł a piece.
    expect(h?.points.map((p) => p.price)).toEqual([400, 400, 250]);
    expect(h?.stores.map((s) => s.store)).toEqual(['Lidl', 'Biedronka']);
    expect(priceHistory(points, 'молоко', 'kg')?.unit).toBe('l');
  });

  it('compares anything bought in pieces per piece too', () => {
    const points = [
      point({ unit: 'kg', price: 2571, qty: 3, packAmount: 105, packUnit: 'g', total: 810, date: '2026-12-06' }),
      point({ unit: 'pcs', price: 209, qty: 4, packAmount: null, packUnit: null, total: 836, store: 'Lidl' }),
      point({ unit: 'kg', price: 1500, qty: 0.4, qtyUnit: 'kg', packAmount: null, packUnit: null, total: 600 }),
    ];
    const h = priceHistory(points, 'молоко', 'pcs');
    expect(h?.units).toEqual(['kg', 'pcs']);
    // The weighed one has no pieces.
    expect(h?.points.map((p) => [p.price, p.unit])).toEqual([
      [209, 'pcs'],
      [270, 'pcs'],
    ]);
    expect(h?.all.map((p) => p.unit)).toEqual(['pcs', 'kg', 'kg']);
    expect(priceHistory(points, 'молоко')?.unit).toBe('kg');
  });

  it('is null for a product never bought', () => {
    expect(priceHistory([point({})], 'сир')).toBeNull();
  });
});

describe('storesByCount', () => {
  it('orders Stores by visits, then by name', () => {
    expect(
      storesByCount([
        point({ store: 'Lidl' }),
        point({ store: 'Żabka' }),
        point({ store: 'Żabka' }),
        point({ store: 'Aldi' }),
      ]),
    ).toEqual(['Żabka', 'Aldi', 'Lidl']);
  });
});

describe('withTheirsToCompare', () => {
  it("keeps the other person's private purchases only of products bought by you or together", () => {
    const points = [
      point({ key: 'mine', name: 'Пиво' }),
      point({ key: 'their-beer', name: 'пиво ', theirs: true }),
      point({ key: 'their-pasta', name: 'макарони', theirs: true }),
      point({ key: 'shared', name: 'сир' }),
      point({ key: 'their-cheese', name: 'Сир', theirs: true }),
    ];
    expect(withTheirsToCompare(points).map((p) => p.key)).toEqual(['mine', 'their-beer', 'shared', 'their-cheese']);
  });
});
