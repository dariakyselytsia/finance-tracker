import { describe, expect, it } from 'vitest';
import {
  categoriesOf,
  moveTargets,
  nameProblem,
  nameSuggestions,
  nextOrder,
  normalizeName,
  type Category,
} from '../../src/data/categories';
import { SEED } from '../../src/data/seed';

function cat(over: Partial<Category> & Pick<Category, 'id' | 'name'>): Category {
  return { ledger: 'her', kind: 'expense', archived: false, isOther: false, order: 1, ...over };
}

describe('normalizeName', () => {
  it('trims and collapses whitespace', () => {
    expect(normalizeName('  Їжа   вдома ')).toBe('Їжа вдома');
  });
});

describe('nameProblem', () => {
  const siblings = [cat({ id: 'a', name: 'Продукти' }), cat({ id: 'b', name: 'Старе', archived: true })];

  it('rejects empty names', () => {
    expect(nameProblem('   ', siblings)).toMatch(/порожньою/);
  });

  it('rejects duplicates regardless of case and spacing', () => {
    expect(nameProblem(' продукти ', siblings)).toBe('Така Категорія вже є');
  });

  it('points to the archive when the duplicate is archived', () => {
    expect(nameProblem('старе', siblings)).toMatch(/архіві/);
  });

  it('lets a Category keep its own name when renamed', () => {
    expect(nameProblem('Продукти', siblings, 'a')).toBeNull();
  });

  it('accepts a new name', () => {
    expect(nameProblem('Кава', siblings)).toBeNull();
  });
});

describe('nameSuggestions', () => {
  const all = [
    cat({ id: '1', ledger: 'her', name: 'Продукти' }),
    cat({ id: '2', ledger: 'his', name: 'Спортзал' }),
    cat({ id: '3', ledger: 'his', name: 'продукти' }),
    cat({ id: '4', ledger: 'shared', name: 'Побут' }),
    cat({ id: 'other-expense', ledger: 'his', name: 'Інше', isOther: true }),
  ];

  it("suggests names from every Ledger, including the other person's", () => {
    expect(nameSuggestions(all, 'her', 'expense')).toEqual(['Побут', 'Спортзал']);
  });

  it('skips names the Ledger already has, and Other', () => {
    expect(nameSuggestions(all, 'shared', 'expense')).toEqual(['Продукти', 'Спортзал']);
  });
});

describe('categoriesOf', () => {
  it('sorts by order and puts Other last', () => {
    const all = [
      cat({ id: 'other-expense', name: 'Інше', isOther: true, order: 0 }),
      cat({ id: 'b', name: 'Б', order: 2 }),
      cat({ id: 'a', name: 'А', order: 1 }),
      cat({ id: 'x', name: 'Зарплата', kind: 'income' }),
    ];
    expect(categoriesOf(all, 'her', 'expense').map((c) => c.id)).toEqual(['a', 'b', 'other-expense']);
  });
});

describe('nextOrder', () => {
  it('goes after every ordinary Category, ignoring Other', () => {
    const siblings = [cat({ id: 'a', name: 'А', order: 3 }), cat({ id: 'o', name: 'Інше', isOther: true, order: 1e6 })];
    expect(nextOrder(siblings)).toBe(4);
  });
});

describe('SEED', () => {
  it('gives every Ledger and kind exactly one Other at the fixed id', () => {
    for (const [ledger, list] of Object.entries(SEED)) {
      const others = list.filter((c) => c.isOther);
      const kinds = ledger === 'shared' ? ['expense'] : ['expense', 'income'];
      expect(others.map((c) => c.id).sort()).toEqual(kinds.map((k) => `other-${k}`).sort());
    }
  });

  it('gives the shared Ledger no income Categories', () => {
    expect(SEED.shared.every((c) => c.kind === 'expense')).toBe(true);
  });
});

describe('moveTargets', () => {
  it('offers active Categories of the same Ledger and kind, except the source', () => {
    const from = cat({ id: 'other-expense', name: 'Інше', isOther: true, order: 1e6 });
    const all = [
      from,
      cat({ id: 'a', name: 'А' }),
      cat({ id: 'old', name: 'Старе', archived: true }),
      cat({ id: 'inc', name: 'Зарплата', kind: 'income' }),
      cat({ id: 'sh', name: 'Спільне', ledger: 'shared' }),
    ];
    expect(moveTargets(all, from).map((c) => c.id)).toEqual(['a']);
  });
});
