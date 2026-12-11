import { describe, expect, it } from 'vitest';
import { branches } from '../../src/designs/classic/branches';

describe('branches', () => {
  it('fans one price out to every price of the next day, and back in', () => {
    expect(branches([30], [29, 40, 40])).toEqual([
      [30, 29],
      [30, 40],
      [30, 40],
    ]);
    expect(branches([29, 40], [35])).toEqual([
      [29, 35],
      [40, 35],
    ]);
  });

  it('pairs several with several in order, joining each at least once', () => {
    expect(branches([1, 2], [1, 2])).toEqual([
      [1, 1],
      [2, 2],
    ]);
    const pairs = branches([1, 2, 3], [10, 20]);
    expect(pairs).toEqual([
      [1, 10],
      [2, 20],
      [3, 20],
    ]);
  });

  it('is one line from one price to one price', () => {
    expect(branches([5], [6])).toEqual([[5, 6]]);
  });
});
