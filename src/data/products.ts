import { parseAmount, type Grosze } from './money';
import { LINE_NAME_MAX, type PackUnit, type QtyUnit } from './receipts';

/**
 * A product on a manual Expense, so price history works without a Receipt.
 * Stored as `transactions/{id}/lines/{id}`, like a Receipt line, with the
 * Store and date copied in for price history.
 */
export interface Product {
  /** Firestore id of a product already saved, or null for a new one. */
  id: string | null;
  /** The Generic name. */
  nameUk: string;
  qty: number;
  qtyUnit: QtyUnit;
  packAmount: number | null;
  packUnit: PackUnit | null;
  total: Grosze;
}

/** A product row as typed on the Expense form. */
export interface ProductInput {
  /** Stable React key; not stored. */
  key: string;
  id: string | null;
  name: string;
  qty: string;
  qtyUnit: QtyUnit;
  /** Empty when the Pack size is unknown, or for weighed goods. */
  packAmount: string;
  packUnit: PackUnit;
  /** Empty means the whole Expense, allowed only when it is the only product. */
  total: string;
}

export const PRODUCTS_MAX = 20;

let keySeq = 0;
const newKey = () => `product-${++keySeq}`;

export function emptyProduct(): ProductInput {
  return { key: newKey(), id: null, name: '', qty: '1', qtyUnit: 'pcs', packAmount: '', packUnit: 'g', total: '' };
}

const num = (n: number) => String(n).replace('.', ',');

/** A saved product back into form fields. */
export function productInput(p: Product): ProductInput {
  return {
    key: newKey(),
    id: p.id,
    name: p.nameUk,
    qty: num(p.qty),
    qtyUnit: p.qtyUnit,
    packAmount: p.packAmount === null ? '' : num(p.packAmount),
    packUnit: p.packUnit ?? 'g',
    total: (p.total / 100).toFixed(2).replace('.', ','),
  };
}

/** A positive decimal number as typed ("0,5", "1.25"), or null. */
export function parseQty(s: string): number | null {
  const n = Number(s.replace(/\s/g, '').replace(',', '.'));
  return s.trim() && Number.isFinite(n) && n > 0 && n <= 100_000 ? Math.round(n * 1000) / 1000 : null;
}

/**
 * Checks the products typed on an Expense of `amount`. A single product with
 * no price takes the whole Expense; together they can't cost more than it.
 */
export function parseProducts(
  inputs: readonly ProductInput[],
  amount: Grosze | null,
): { products: Product[]; problem: string | null } {
  const products: Product[] = [];
  for (const p of inputs) {
    const nameUk = p.name.replace(/\s+/g, ' ').trim().toLocaleLowerCase('uk').slice(0, LINE_NAME_MAX);
    if (!nameUk) return { products: [], problem: 'Вкажи назву продукту' };
    const qty = parseQty(p.qty);
    if (qty === null) return { products: [], problem: `Вкажи кількість для «${nameUk}»` };
    const weighed = p.qtyUnit !== 'pcs';
    const packAmount = weighed || !p.packAmount.trim() ? null : parseQty(p.packAmount);
    if (!weighed && p.packAmount.trim() && packAmount === null)
      return { products: [], problem: `Перевір фасовку «${nameUk}»` };
    let total: Grosze | null;
    if (p.total.trim()) total = parseAmount(p.total);
    else total = inputs.length === 1 ? amount : null;
    if (total === null) return { products: [], problem: `Вкажи ціну «${nameUk}»` };
    products.push({
      id: p.id,
      nameUk,
      qty,
      qtyUnit: p.qtyUnit,
      packAmount,
      packUnit: packAmount === null ? null : p.packUnit,
      total,
    });
  }
  const sum = products.reduce((s, p) => s + p.total, 0);
  if (amount !== null && sum > amount) return { products, problem: 'Продукти разом дорожчі за всю витрату' };
  return { products, problem: null };
}
