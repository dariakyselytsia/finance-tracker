import { describe, expect, it } from 'vitest';
import type { PricePoint } from '../../src/data/prices';
import { everyLabel, hasRhythm, runningLow, snoozeUntil } from '../../src/data/restock';

let n = 0;
const buy = (name: string, ...dates: string[]): PricePoint[] =>
  dates.map((date) => ({
    key: `p${++n}`,
    name,
    store: 'Lidl',
    date,
    price: 400,
    unit: 'l',
    qty: 1,
    qtyUnit: 'pcs',
    packAmount: 1,
    packUnit: 'l',
    total: 400,
  }));
const milk = buy('Молоко', '2026-12-01', '2026-12-06', '2026-12-11');

describe('runningLow', () => {
  it('waits for the usual time to pass, then shows how often and how long ago', () => {
    expect(runningLow(milk, '2026-12-15', [])).toEqual([]);
    expect(runningLow(milk, '2026-12-16', [])).toEqual([{ key: 'молоко', name: 'Молоко', every: 5, since: 5 }]);
  });

  it('needs three different days, not three lines of one Receipt', () => {
    const cheese = buy('Сир', '2026-12-01', '2026-12-01', '2026-12-04');
    expect(runningLow(cheese, '2026-12-08', [])).toEqual([]);
    expect(hasRhythm(cheese, '2026-12-08')).toBe(false);
    expect(hasRhythm(milk, '2026-12-12')).toBe(true);
  });

  it("isn't thrown off by one long gap, and drops what was likely given up", () => {
    const coffee = buy('Кава', '2026-09-01', '2026-11-20', '2026-11-27', '2026-12-04');
    expect(runningLow(coffee, '2026-12-12', [])[0]).toMatchObject({ every: 7, since: 8 });
    expect(runningLow(milk, '2027-02-01', [])).toEqual([]);
  });

  it('leaves out what is on the list, under a longer or a shorter name', () => {
    const named = buy('Молоко 3,2%', '2026-12-01', '2026-12-06', '2026-12-11');
    expect(runningLow(named, '2026-12-20', ['молоко'])).toEqual([]);
    expect(runningLow(milk, '2026-12-20', ['Молоко безлактозне'])).toEqual([]);
    expect(runningLow(milk, '2026-12-20', ['хліб', ''])).toHaveLength(1);
  });

  it('puts the most overdue first, and daily things only after two days', () => {
    const bread = buy('Хліб', '2026-12-14', '2026-12-15', '2026-12-16');
    expect(runningLow([...milk, ...bread], '2026-12-17', []).map((p) => p.name)).toEqual(['Молоко']);
    expect(runningLow([...milk, ...bread], '2026-12-20', []).map((p) => p.name)).toEqual(['Хліб', 'Молоко']);
  });

  it('stays quiet after «ще є» until half the usual time is over', () => {
    const [p] = runningLow(milk, '2026-12-16', []);
    const snoozed = { [p.key]: snoozeUntil(p, '2026-12-16') };
    expect(snoozed).toEqual({ молоко: '2026-12-19' });
    expect(runningLow(milk, '2026-12-18', [], snoozed)).toEqual([]);
    expect(runningLow(milk, '2026-12-19', [], snoozed)).toHaveLength(1);
  });
});

describe('everyLabel', () => {
  it('speaks of weeks when they are whole', () => {
    expect([2, 5, 7, 14, 21, 30].map(everyLabel)).toEqual([
      'раз на 2 дні',
      'раз на 5 днів',
      'раз на тиждень',
      'раз на 2 тижні',
      'раз на 3 тижні',
      'раз на 30 днів',
    ]);
  });
});
