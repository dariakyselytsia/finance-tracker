import { describe, expect, it } from 'vitest';
import { cleanText, sortItems, type ShoppingItem } from '../../src/data/shopping';

const item = (id: string, createdMs: number, done = false): ShoppingItem => ({
  id,
  text: id,
  qty: '',
  done,
  createdMs,
  pending: false,
});

describe('sortItems', () => {
  it('lists what is left to buy first, in the order added, then bought items', () => {
    const sorted = sortItems([item('c', 3, true), item('b', 2), item('a', 1), item('d', 0, true)]);
    expect(sorted.map((i) => i.id)).toEqual(['a', 'b', 'd', 'c']);
  });
});

describe('cleanText', () => {
  it('collapses spaces and trims to the limit', () => {
    expect(cleanText('  молоко   3,2% ', 100)).toBe('молоко 3,2%');
    expect(cleanText('abcdef', 3)).toBe('abc');
  });
});
