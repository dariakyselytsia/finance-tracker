import { useId, useState } from 'react';
import { formatMoney, formatPln, type Grosze } from '../../data/money';
import { parseQty } from '../../data/products';
import { comparablePrice, PACK_UNITS, QTY_UNITS, type Measure, type PackUnit, type QtyUnit } from '../../data/receipts';
import styles from './Sheet.module.css';
import products from './ProductsField.module.css';
import own from './MeasureField.module.css';

const UNIT = { pcs: 'шт', kg: 'кг', l: 'л', g: 'г', ml: 'мл' } as const;
const num = (n: number) => n.toLocaleString('uk-UA', { maximumFractionDigits: 3 });
const typed = (n: number) => String(n).replace('.', ',');

/** "3 шт × 105 г", "0,266 кг". */
export function measureText(m: Measure): string {
  if (m.qtyUnit !== 'pcs') return `${num(m.qty)} ${UNIT[m.qtyUnit]}`;
  const pack = m.packAmount && m.packUnit ? ` × ${num(m.packAmount)} ${UNIT[m.packUnit]}` : '';
  return `${num(m.qty)} ${UNIT.pcs}${pack}`;
}

/** "3 шт × 105 г · 25,71 zł/кг": the measure with its Comparable price, when it says more than the total. */
export function measureSummary(line: Measure & { total: Grosze }, inPln = false): string {
  const cmp = comparablePrice(line);
  const per =
    cmp && (cmp.unit !== 'pcs' || line.qty !== 1)
      ? ` · ${(inPln ? formatPln : formatMoney)(cmp.price)}/${UNIT[cmp.unit]}`
      : '';
  return measureText(line) + per;
}

/**
 * The inputs for a line's quantity and Pack size, filled from the line when
 * they appear. Only a valid quantity is passed on; an empty or unreadable
 * Pack size means none.
 */
export function MeasureInputs({ id, line, onChange }: { id?: string; line: Measure; onChange: (m: Measure) => void }) {
  const [qty, setQty] = useState(() => typed(line.qty));
  const [qtyUnit, setQtyUnit] = useState<QtyUnit>(line.qtyUnit);
  const [pack, setPack] = useState(() => (line.packAmount === null ? '' : typed(line.packAmount)));
  const [packUnit, setPackUnit] = useState<PackUnit>(line.packUnit ?? 'g');

  function change(next: Partial<{ qty: string; qtyUnit: QtyUnit; pack: string; packUnit: PackUnit }>) {
    const v = { qty, qtyUnit, pack, packUnit, ...next };
    setQty(v.qty);
    setQtyUnit(v.qtyUnit);
    setPack(v.pack);
    setPackUnit(v.packUnit);
    const q = parseQty(v.qty);
    if (q === null) return;
    const p = v.qtyUnit === 'pcs' && v.pack.trim() ? parseQty(v.pack) : null;
    onChange({ qty: q, qtyUnit: v.qtyUnit, packAmount: p, packUnit: p === null ? null : v.packUnit });
  }

  return (
    <div id={id} className={`${products.numbers} ${own.editor}`}>
      <input
        className={`${styles.input} ${products.small}`}
        value={qty}
        inputMode="decimal"
        aria-label="Кількість"
        aria-invalid={parseQty(qty) === null}
        onChange={(e) => change({ qty: e.target.value })}
      />
      <select
        className={`${styles.input} ${products.unit}`}
        value={qtyUnit}
        aria-label="Одиниця"
        onChange={(e) => change({ qtyUnit: e.target.value as QtyUnit })}
      >
        {QTY_UNITS.map((u) => (
          <option key={u} value={u}>
            {UNIT[u]}
          </option>
        ))}
      </select>
      {qtyUnit === 'pcs' && (
        <>
          <span className={products.times}>×</span>
          <input
            className={`${styles.input} ${products.small}`}
            value={pack}
            inputMode="decimal"
            placeholder="фас."
            aria-label="Фасовка"
            aria-invalid={pack.trim() !== '' && parseQty(pack) === null}
            onChange={(e) => change({ pack: e.target.value })}
          />
          <select
            className={`${styles.input} ${products.unit}`}
            value={packUnit}
            aria-label="Одиниця фасовки"
            onChange={(e) => change({ packUnit: e.target.value as PackUnit })}
          >
            {PACK_UNITS.map((u) => (
              <option key={u} value={u}>
                {UNIT[u]}
              </option>
            ))}
          </select>
        </>
      )}
    </div>
  );
}

/**
 * A Receipt line's quantity and Pack size with its Comparable price; «змінити»
 * opens them, so a Pack size the scan missed can be added.
 */
export function MeasureField({
  line,
  onChange,
  inPln = false,
}: {
  line: Measure & { total: Grosze };
  onChange: (m: Measure) => void;
  /** Beside a total typed in złoty: its price per unit in złoty too, whatever the Display currency. */
  inPln?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const editorId = useId();

  return (
    <div className={own.measure}>
      {open ? (
        <MeasureInputs id={editorId} line={line} onChange={onChange} />
      ) : (
        <span className={own.text}>{measureSummary(line, inPln)}</span>
      )}
      <button
        type="button"
        className={own.toggle}
        aria-expanded={open}
        aria-controls={open ? editorId : undefined}
        onClick={() => setOpen(!open)}
      >
        {open ? 'готово' : 'змінити'}
      </button>
    </div>
  );
}
