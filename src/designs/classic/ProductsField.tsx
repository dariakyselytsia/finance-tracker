import { useId } from 'react';
import { formatMoney, formatPln, parseAmount, type Grosze } from '../../data/money';
import { lastPurchase, nameKey, productList, type PricePoint } from '../../data/prices';
import { emptyProduct, parseQty, PRODUCTS_MAX, type Product, type ProductInput } from '../../data/products';
import { comparablePrice, PACK_UNITS, QTY_UNITS, STORE_MAX } from '../../data/receipts';
import styles from './Sheet.module.css';
import scan from './ScanSheet.module.css';
import own from './ProductsField.module.css';

const UNIT = { pcs: 'шт', kg: 'кг', l: 'л', g: 'г', ml: 'мл' } as const;
const num = (n: number) => n.toLocaleString('uk-UA', { maximumFractionDigits: 3 });

interface Props {
  products: ProductInput[];
  onProducts: (change: (list: ProductInput[]) => ProductInput[]) => void;
  store: string;
  onStore: (store: string) => void;
  /** The Expense's note, which the Store defaults to. */
  note: string;
  /** The Expense's amount, which a single product without a price takes. */
  amount: Grosze | null;
  /** Products bought before, for suggestions; null while loading. */
  known: PricePoint[] | null;
  problem: string | null;
}

/**
 * Products on a manual Expense: picked from those bought before or new, with
 * quantity, Pack size and price, so price history works without a Receipt.
 */
export function ProductsField({ products, onProducts, store, onStore, note, amount, known, problem }: Props) {
  const listId = useId();
  const set = (key: string, change: Partial<ProductInput>) =>
    onProducts((list) => list.map((p) => (p.key === key ? { ...p, ...change } : p)));

  /** A product bought before brings back its unit and Pack size, unless they were already changed. */
  function rename(p: ProductInput, name: string) {
    const last = known && lastPurchase(known, nameKey(name));
    const untouched = p.qty === '1' && p.qtyUnit === 'pcs' && !p.packAmount;
    if (!last || !untouched) return set(p.key, { name });
    set(p.key, {
      name,
      qtyUnit: last.qtyUnit,
      qty: last.qtyUnit === 'pcs' ? '1' : '',
      packAmount: last.packAmount === null ? '' : String(last.packAmount).replace('.', ','),
      packUnit: last.packUnit ?? 'g',
    });
  }

  return (
    <fieldset className={styles.fieldset}>
      <legend className={styles.label}>Продукти{products.length === 0 ? ' · необов’язково' : ''}</legend>
      {products.length === 0 && <p className={own.hint}>Щоб ця покупка була в історії цін, як із Чека.</p>}

      <datalist id={listId}>
        {(known ? productList(known) : []).map((p) => (
          <option key={p.key} value={p.name} />
        ))}
      </datalist>

      <div className={scan.lines}>
        {products.map((p) => {
          const qty = parseQty(p.qty);
          const total = p.total.trim() ? parseAmount(p.total) : products.length === 1 ? amount : null;
          const pack = p.qtyUnit === 'pcs' && p.packAmount.trim() ? parseQty(p.packAmount) : null;
          const cmp =
            qty !== null && total !== null
              ? comparablePrice({
                  qty,
                  qtyUnit: p.qtyUnit,
                  packAmount: pack,
                  packUnit: pack === null ? null : p.packUnit,
                  total,
                })
              : null;
          return (
            <div key={p.key} className={scan.line}>
              <div className={scan.lineMain}>
                <input
                  className={`${styles.input} ${scan.select}`}
                  value={p.name}
                  list={listId}
                  placeholder="назва, напр. молоко"
                  aria-label="Продукт"
                  autoComplete="off"
                  onChange={(e) => rename(p, e.target.value)}
                />
                <button
                  type="button"
                  className={scan.remove}
                  aria-label="Прибрати продукт"
                  onClick={() => onProducts((list) => list.filter((x) => x.key !== p.key))}
                >
                  ×
                </button>
              </div>
              <div className={own.numbers}>
                <input
                  className={`${styles.input} ${own.small}`}
                  value={p.qty}
                  inputMode="decimal"
                  aria-label="Кількість"
                  aria-invalid={qty === null}
                  onChange={(e) => set(p.key, { qty: e.target.value })}
                />
                <select
                  className={`${styles.input} ${own.unit}`}
                  value={p.qtyUnit}
                  aria-label="Одиниця"
                  onChange={(e) => set(p.key, { qtyUnit: e.target.value as ProductInput['qtyUnit'] })}
                >
                  {QTY_UNITS.map((u) => (
                    <option key={u} value={u}>
                      {UNIT[u]}
                    </option>
                  ))}
                </select>
                {p.qtyUnit === 'pcs' && (
                  <>
                    <span className={own.times}>×</span>
                    <input
                      className={`${styles.input} ${own.small}`}
                      value={p.packAmount}
                      inputMode="decimal"
                      placeholder="фас."
                      aria-label="Фасовка"
                      onChange={(e) => set(p.key, { packAmount: e.target.value })}
                    />
                    <select
                      className={`${styles.input} ${own.unit}`}
                      value={p.packUnit}
                      aria-label="Одиниця фасовки"
                      onChange={(e) => set(p.key, { packUnit: e.target.value as ProductInput['packUnit'] })}
                    >
                      {PACK_UNITS.map((u) => (
                        <option key={u} value={u}>
                          {UNIT[u]}
                        </option>
                      ))}
                    </select>
                  </>
                )}
                <span className={`${scan.inline} ${own.price}`}>
                  <input
                    className={`${styles.input} ${scan.money}`}
                    value={p.total}
                    inputMode="decimal"
                    placeholder={products.length === 1 && amount !== null ? 'вся' : 'ціна'}
                    aria-label="Ціна"
                    onChange={(e) => set(p.key, { total: e.target.value })}
                  />
                  <span className={own.currency}>zł</span>
                </span>
              </div>
              {cmp && cmp.unit !== 'pcs' && (
                <p className={scan.meta}>
                  {formatPln(cmp.price)}/{UNIT[cmp.unit]}
                </p>
              )}
              {cmp && cmp.unit === 'pcs' && qty !== null && qty > 1 && (
                <p className={scan.meta}>
                  {formatPln(cmp.price)}/{UNIT.pcs} · {num(qty)} {UNIT.pcs}
                </p>
              )}
            </div>
          );
        })}
      </div>

      {products.length < PRODUCTS_MAX && (
        <button type="button" className={scan.addLine} onClick={() => onProducts((list) => [...list, emptyProduct()])}>
          + продукт
        </button>
      )}

      {products.length > 0 && (
        <label className={`${styles.field} ${own.store}`}>
          <span className={styles.label}>Магазин</span>
          <input
            className={styles.input}
            value={store}
            maxLength={STORE_MAX}
            placeholder={note.trim() || 'напр. Biedronka'}
            onChange={(e) => onStore(e.target.value)}
          />
        </label>
      )}
      {problem && <span className={styles.problem}>{problem}</span>}
    </fieldset>
  );
}

/** Products of an Expense the person can't change: the other person's, shown as a list. */
export function ProductsList({ products, store }: { products: Product[]; store: string }) {
  return (
    <div className={styles.fieldset}>
      <span className={styles.label}>Продукти{store ? ` · ${store}` : ''}</span>
      <ul className={own.list}>
        {products.map((p) => (
          <li key={p.id ?? p.nameUk}>
            <span>
              {p.nameUk}{' '}
              <span className={own.muted}>
                {num(p.qty)} {UNIT[p.qtyUnit]}
                {p.packAmount && p.packUnit ? ` × ${num(p.packAmount)} ${UNIT[p.packUnit]}` : ''}
              </span>
            </span>
            <span className={scan.money}>{formatMoney(p.total)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
