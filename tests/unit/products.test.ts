import { describe, expect, it } from 'vitest';
import { emptyProduct, parseProducts, parseQty, productInput, type ProductInput } from '../../src/data/products';

const input = (over: Partial<ProductInput>): ProductInput => ({ ...emptyProduct(), name: 'Молоко', ...over });

describe('parseQty', () => {
  it('reads decimals with a comma or a point', () => {
    expect(parseQty('0,5')).toBe(0.5);
    expect(parseQty('1.25')).toBe(1.25);
    expect(parseQty('')).toBeNull();
    expect(parseQty('0')).toBeNull();
    expect(parseQty('abc')).toBeNull();
  });
});

describe('parseProducts', () => {
  it('gives a single product without a price the whole Expense', () => {
    const { products, problem } = parseProducts([input({ qty: '2', packAmount: '1', packUnit: 'l' })], 798);
    expect(problem).toBeNull();
    expect(products).toEqual([
      { id: null, nameUk: 'молоко', qty: 2, qtyUnit: 'pcs', packAmount: 1, packUnit: 'l', total: 798 },
    ]);
  });

  it('needs a price on each of several products, together not above the Expense', () => {
    expect(parseProducts([input({}), input({ name: 'хліб' })], 1000).problem).toMatch(/ціну/);
    expect(parseProducts([input({ total: '6' }), input({ name: 'хліб', total: '5' })], 1000).problem).toMatch(
      /дорожчі/,
    );
    expect(parseProducts([input({ total: '6' }), input({ name: 'хліб', total: '4' })], 1000).problem).toBeNull();
  });

  it('drops the Pack size of weighed goods and an empty one', () => {
    const [weighed] = parseProducts([input({ qty: '0,734', qtyUnit: 'kg', packAmount: '500' })], 500).products;
    expect(weighed).toMatchObject({ qty: 0.734, qtyUnit: 'kg', packAmount: null, packUnit: null });
    const [loose] = parseProducts([input({ packAmount: '' })], 500).products;
    expect(loose).toMatchObject({ packAmount: null, packUnit: null });
  });

  it('asks for a name, a quantity and a readable Pack size', () => {
    expect(parseProducts([input({ name: ' ' })], 500).problem).toMatch(/назву/);
    expect(parseProducts([input({ qty: '' })], 500).problem).toMatch(/кількість/);
    expect(parseProducts([input({ packAmount: 'x' })], 500).problem).toMatch(/фасовку/);
  });

  it('round-trips a saved product through the form', () => {
    const saved = {
      id: 'p1',
      nameUk: 'сир',
      qty: 1,
      qtyUnit: 'pcs' as const,
      packAmount: 0.2,
      packUnit: 'kg' as const,
      total: 1299,
    };
    expect(parseProducts([productInput(saved)], 2000).products).toEqual([saved]);
  });
});
