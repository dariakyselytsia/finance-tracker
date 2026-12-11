import { useEffect, useId, useMemo, useState } from 'react';
import type { Firestore } from 'firebase/firestore';
import { dateLabel, dateShort } from '../../data/dates';
import { formatMoney } from '../../data/money';
import { loadPricePoints } from '../../data/priceStore';
import { priceHistory, productList, searchProducts, storesByCount, type PricePoint } from '../../data/prices';
import type { ComparableUnit } from '../../data/receipts';
import type { Person } from '../../data/types';
import { Legend, PriceDots, SERIES, type Dot } from './charts';
import app from './App.module.css';
import ledgerStyles from './Ledger.module.css';
import styles from './Sheet.module.css';
import ov from './Overview.module.css';

type Load = { status: 'loading' } | { status: 'ready'; points: PricePoint[] } | { status: 'error'; message: string };

const PER: Record<ComparableUnit, string> = { kg: 'кг', l: 'л', pcs: 'шт' };
const perUnit = (g: number, unit: ComparableUnit) => `${formatMoney(g)}/${PER[unit]}`;
const PACK: Record<string, string> = { g: 'г', kg: 'кг', ml: 'мл', l: 'л', pcs: 'шт' };
const qtyNumber = (n: number) => n.toLocaleString('uk-UA', { maximumFractionDigits: 3 });

/** What was bought, as on the Receipt: "2 × 0,5 л", "0,734 кг". */
function bought(p: PricePoint): string {
  if (p.qtyUnit !== 'pcs') return `${qtyNumber(p.qty)} ${PACK[p.qtyUnit]}`;
  const pack =
    p.packAmount && p.packUnit && p.packUnit !== 'pcs' ? ` × ${qtyNumber(p.packAmount)} ${PACK[p.packUnit]}` : '';
  return `${qtyNumber(p.qty)}${pack ? '' : ' шт'}${pack}`;
}

/** Price history of one product, picked from every product on your Receipts. */
export function PricesView({ db, who }: { db: Firestore; who: Person }) {
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [search, setSearch] = useState('');
  const [picked, setPicked] = useState<string | null>(null);
  const [dot, setDot] = useState<string | null>(null);
  const [unit, setUnit] = useState<ComparableUnit | undefined>(undefined);
  const searchId = useId();
  const selectId = useId();

  useEffect(() => {
    let live = true;
    loadPricePoints(db, who).then(
      (points) => live && setLoad({ status: 'ready', points }),
      (err: unknown) => live && setLoad({ status: 'error', message: err instanceof Error ? err.message : String(err) }),
    );
    return () => {
      live = false;
    };
  }, [db, who]);

  const points = load.status === 'ready' ? load.points : [];
  const products = useMemo(() => productList(points), [points]);
  const found = useMemo(() => searchProducts(products, search), [products, search]);
  // The picked product; else the first one the search finds, or without a search the one bought most.
  const mostBought = [...found].sort((a, b) => b.count - a.count)[0];
  const key =
    picked && found.some((p) => p.key === picked) ? picked : ((search.trim() ? found[0] : mostBought)?.key ?? null);
  const history = useMemo(() => (key ? priceHistory(points, key, unit) : null), [points, key, unit]);

  if (load.status === 'loading') return <p className={app.muted}>завантаження…</p>;
  if (load.status === 'error') return <p className={styles.problem}>Не вдалося завантажити ціни: {load.message}</p>;
  if (products.length === 0)
    return <p className={app.cardText}>Ціни з'являться, коли будуть збережені Чеки з продуктами.</p>;

  const storeOrder = history ? storesByCount(history.points) : [];
  const colorOf = (store: string) => {
    const i = storeOrder.indexOf(store);
    return i >= 0 && i < SERIES.stores.length ? SERIES.stores[i] : SERIES.rest;
  };
  const legend = storeOrder.slice(0, SERIES.stores.length).map((s) => ({ key: s, label: s, color: colorOf(s) }));
  if (storeOrder.length > SERIES.stores.length)
    legend.push({ key: 'rest', label: 'інші магазини', color: SERIES.rest });

  const dots: Dot[] = history
    ? history.points.map((p) => ({
        key: p.key,
        date: p.date,
        value: p.price,
        color: colorOf(p.store),
        label: `${dateLabel(p.date)}, ${p.store}: ${perUnit(p.price, history.unit)}`,
      }))
    : [];
  const chosen = history?.points.find((p) => p.key === dot) ?? history?.points[history.points.length - 1] ?? null;

  return (
    <>
      <div className={ov.picker}>
        <label className={styles.field} htmlFor={searchId}>
          <span className={styles.label}>Пошук</span>
          <input
            id={searchId}
            className={styles.input}
            type="search"
            value={search}
            placeholder="молоко, банани…"
            onChange={(e) => {
              setSearch(e.target.value);
              setDot(null);
              setUnit(undefined);
            }}
          />
        </label>
        <label className={styles.field} htmlFor={selectId}>
          <span className={styles.label}>Продукт · {found.length}</span>
          <select
            id={selectId}
            className={styles.input}
            value={key ?? ''}
            disabled={found.length === 0}
            onChange={(e) => {
              setPicked(e.target.value);
              setDot(null);
              setUnit(undefined);
            }}
          >
            {found.length === 0 && <option value="">нічого не знайдено</option>}
            {found.map((p) => (
              <option key={p.key} value={p.key}>
                {p.name} ({p.count})
              </option>
            ))}
          </select>
        </label>
      </div>

      {history && (
        <>
          <section className={ov.section} aria-label="Ціна в часі">
            {history.units.length > 1 ? (
              <div className={ov.unitHead}>
                <h3 className={ov.heading}>Ціна за</h3>
                <div className={`${styles.segmented} ${ov.units}`} role="radiogroup" aria-label="Ціна за">
                  {history.units.map((u) => (
                    <button
                      key={u}
                      type="button"
                      role="radio"
                      aria-checked={history.unit === u}
                      className={styles.segment}
                      onClick={() => {
                        setUnit(u);
                        setDot(null);
                      }}
                    >
                      {PER[u]}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <h3 className={ov.heading}>Ціна за {PER[history.unit]}</h3>
            )}
            {legend.length > 1 && <Legend series={legend} shape="dot" />}
            <PriceDots dots={dots} selected={chosen?.key ?? null} onSelect={setDot} />
            {chosen && (
              <div className={ov.readout} aria-live="polite">
                <div className={ov.readoutHead}>
                  <span>{dateLabel(chosen.date)}</span>
                  <span className={ov.change}>{chosen.store}</span>
                </div>
                <div className={ov.row}>
                  <span className={ov.rowLabel}>
                    <span className={ov.key} style={{ background: colorOf(chosen.store) }} aria-hidden="true" />
                    {bought(chosen)} за {formatMoney(chosen.total)}
                  </span>
                  <span className={ov.rowValue}>{perUnit(chosen.price, history.unit)}</span>
                </div>
              </div>
            )}
            {history.units.length > 1 && (
              <p className={ov.hint}>
                Ціну за {history.units.map((u) => PER[u]).join(' і за ')} не порівняти між собою. Покупка без фасовки
                рахується за штуку.
              </p>
            )}
          </section>

          <section className={ov.section} aria-label="Де дешевше">
            <h3 className={ov.heading}>Де дешевше</h3>
            <ul className={ov.stores}>
              {history.stores.map((s, i) => (
                <li key={s.store} className={ov.store}>
                  <span className={ov.storeName}>
                    <span className={ov.storeDot} style={{ background: colorOf(s.store) }} aria-hidden="true" />
                    {s.store}
                    {i === 0 && history.stores.length > 1 && <span className={ledgerStyles.badge}>дешевше</span>}
                  </span>
                  <span className={ov.rowValue}>{perUnit(s.last, history.unit)}</span>
                  <span className={ov.storeMeta}>
                    {s.count} {s.count === 1 ? 'раз' : s.count < 5 ? 'рази' : 'разів'} · востаннє{' '}
                    {dateShort(s.lastDate)}
                    {s.lowest < s.last && ` · найнижча ${perUnit(s.lowest, history.unit)}`}
                  </span>
                </li>
              ))}
            </ul>
          </section>

          <section className={ov.section} aria-label="Усі покупки">
            <h3 className={ov.heading}>Усі покупки</h3>
            <ul className={ov.purchases}>
              {[...history.all].reverse().map((p) => (
                <li key={p.key} className={ov.purchase}>
                  <span className={ov.trendMain}>
                    <span>{p.store}</span>
                    <span className={ov.trendMeta}>
                      {dateShort(p.date)} · {bought(p)} за {formatMoney(p.total)}
                    </span>
                  </span>
                  <span className={ov.rowValue}>{perUnit(p.price, p.unit)}</span>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </>
  );
}
