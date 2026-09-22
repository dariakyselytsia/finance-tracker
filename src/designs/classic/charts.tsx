import { useLayoutEffect, useRef, useState, type KeyboardEvent, type RefObject } from 'react';
import { monthShort, type IsoDate, type Month } from '../../data/dates';
import type { Grosze } from '../../data/money';
import styles from './Charts.module.css';

/** Series colours, from the theme (Classic's checked with the dataviz palette validator against each Ledger's card). */
export const SERIES = {
  income: 'var(--series-income)',
  her: 'var(--her)',
  his: 'var(--his)',
  /** Stores in a price chart, most visited first; the rest share the neutral. */
  stores: ['#257de0', '#f47230', '#00b894'],
  rest: '#9a8f99',
} as const;

/** The width an element gets from the layout, kept up to date. */
export function useWidth<T extends HTMLElement>(): [RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(Math.floor(el.getBoundingClientRect().width));
    const ro = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width];
}

/** Clean ticks from 0 (or `min`) covering `max`: steps of 1, 2, 2.5 or 5 × 10ⁿ. */
export function niceTicks(max: number, count = 3, min = 0): number[] {
  const span = max - min;
  if (span <= 0) return [min];
  const raw = span / (count - 1);
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= raw) ?? 10 * pow;
  const start = Math.floor(min / step) * step;
  const ticks: number[] = [];
  for (let t = start; t < max + step; t += step) {
    ticks.push(Math.round(t * 1000) / 1000);
    if (t >= max) break;
  }
  return ticks;
}

const whole = new Intl.NumberFormat('uk-UA', { maximumFractionDigits: 0 });

/** Axis label for an amount in grosze: "500", "1 000", "12 тис". */
export function axisMoney(grosze: Grosze): string {
  const zl = grosze / 100;
  return zl >= 10_000 ? `${whole.format(zl / 1000)} тис` : whole.format(zl);
}

/** A column, square at the baseline and rounded at its data end. */
function columnPath(x: number, top: number, w: number, base: number, rounded: boolean): string {
  const r = rounded ? Math.min(4, w / 2, base - top) : 0;
  return `M${x},${base}V${top + r}Q${x},${top} ${x + r},${top}H${x + w - r}Q${x + w},${top} ${x + w},${top + r}V${base}Z`;
}

/** Enter or Space acts like a click on a focusable SVG mark. */
const pressKeys = (act: () => void) => (e: KeyboardEvent) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    act();
  }
};

export interface Series {
  key: string;
  label: string;
  color: string;
  /** One value per month, in grosze. */
  values: Grosze[];
}

export function Legend({
  series,
  shape = 'rect',
}: {
  series: { key: string; label: string; color: string }[];
  shape?: 'rect' | 'dot';
}) {
  return (
    <ul className={styles.legend}>
      {series.map((s) => (
        <li key={s.key}>
          <span className={styles.swatch} data-shape={shape} style={{ background: s.color }} aria-hidden="true" />
          {s.label}
        </li>
      ))}
    </ul>
  );
}

interface ColumnsProps {
  months: Month[];
  series: Series[];
  /** Grouped side by side, or stacked (first series at the bottom). */
  stacked?: boolean;
  selected: number;
  onSelect: (i: number) => void;
  /** Accessible name of one month's group, e.g. "грудень: витрати 1 200 zł". */
  describe: (i: number) => string;
}

const PLOT_H = 150;
const TOP = 8;
const AXIS_W = 44;
const LABELS_H = 30;
const GAP = 2;

/** Columns per month; a month is picked by tapping anywhere in its slot. */
export function MonthColumns({ months, series, stacked = false, selected, onSelect, describe }: ColumnsProps) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const n = months.length;
  const totals = months.map((_, i) => series.reduce((sum, s) => sum + s.values[i], 0));
  const max = Math.max(1, ...(stacked ? totals : series.flatMap((s) => s.values)));
  const ticks = niceTicks(max);
  const top = ticks[ticks.length - 1] || 1;
  const plotW = Math.max(0, width - AXIS_W);
  const slot = n ? plotW / n : 0;
  const base = TOP + PLOT_H;
  const y = (v: number) => base - (v / top) * PLOT_H;
  const k = series.length;
  // Too narrow for every month's name: every other one, counted from the last, and the picked one.
  const showLabel = (i: number) => slot >= 30 || (n - 1 - i) % 2 === 0 || i === selected;
  const firstLabel = months.findIndex((_, i) => showLabel(i));
  const barW = stacked ? Math.min(24, slot * 0.6) : Math.min(24, (slot * 0.76 - GAP * (k - 1)) / k);

  return (
    <div ref={ref} className={styles.chart}>
      {width > 0 && (
        <svg width={width} height={base + LABELS_H} role="group" aria-label="Стовпчики по місяцях">
          {ticks.map((t) => (
            <g key={t}>
              <line className={styles.grid} x1={AXIS_W} x2={width} y1={y(t)} y2={y(t)} />
              <text className={styles.tick} x={AXIS_W - 6} y={y(t)} dy="0.32em" textAnchor="end">
                {axisMoney(t)}
              </text>
            </g>
          ))}
          {months.map((m, i) => {
            const x0 = AXIS_W + i * slot;
            const groupW = stacked ? barW : barW * k + GAP * (k - 1);
            const left = x0 + (slot - groupW) / 2;
            let acc = 0;
            const visible = series.map((s) => s.values[i] > 0);
            const lastVisible = visible.lastIndexOf(true);
            return (
              <g key={m}>
                {i === selected && (
                  <rect className={styles.band} x={x0 + 1} y={TOP - 4} width={slot - 2} height={PLOT_H + 4} rx={6} />
                )}
                {series.map((s, j) => {
                  const v = s.values[i];
                  if (v <= 0) return null;
                  if (!stacked) {
                    const x = left + j * (barW + GAP);
                    return <path key={s.key} d={columnPath(x, y(v), barW, base, true)} fill={s.color} />;
                  }
                  const from = acc;
                  acc += v;
                  // A 2px gap in the surface colour between stacked segments.
                  const bottom = from > 0 ? y(from) - GAP : base;
                  const segTop = Math.min(y(acc), bottom - 1);
                  return (
                    <path key={s.key} d={columnPath(left, segTop, barW, bottom, j === lastVisible)} fill={s.color} />
                  );
                })}
                {showLabel(i) && (
                  <text
                    className={styles.tick}
                    data-selected={i === selected}
                    x={x0 + slot / 2}
                    y={base + 14}
                    textAnchor="middle"
                  >
                    {monthShort(m)}
                  </text>
                )}
                {showLabel(i) && (i === firstLabel || m.endsWith('-01')) && (
                  <text className={styles.year} x={x0 + slot / 2} y={base + 27} textAnchor="middle">
                    {m.slice(0, 4)}
                  </text>
                )}
                <rect
                  className={styles.hit}
                  x={x0}
                  y={0}
                  width={slot}
                  height={base + LABELS_H}
                  tabIndex={0}
                  role="button"
                  aria-pressed={i === selected}
                  aria-label={describe(i)}
                  onClick={() => onSelect(i)}
                  onKeyDown={pressKeys(() => onSelect(i))}
                />
              </g>
            );
          })}
          <line className={styles.baseline} x1={AXIS_W} x2={width} y1={base} y2={base} />
        </svg>
      )}
    </div>
  );
}

/** A small run of columns with no axes: the shape of a year at a glance. */
export function MiniColumns({
  values,
  highlight,
  height = 32,
}: {
  values: Grosze[];
  highlight: number;
  height?: number;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const max = Math.max(1, ...values);
  const slot = values.length ? width / values.length : 0;
  const w = Math.max(2, Math.min(24, slot * 0.64));
  return (
    <div ref={ref} className={styles.mini} aria-hidden="true">
      {width > 0 && (
        <svg width={width} height={height}>
          <line className={styles.grid} x1={0} x2={width} y1={height - 0.5} y2={height - 0.5} />
          {values.map((v, i) =>
            v > 0 ? (
              <path
                key={i}
                className={i === highlight ? styles.miniNow : styles.miniBar}
                d={columnPath(i * slot + (slot - w) / 2, height - Math.max(2, (v / max) * height), w, height, true)}
              />
            ) : null,
          )}
        </svg>
      )}
    </div>
  );
}

const DAY = 86_400_000;
const dayNumber = (d: IsoDate) => {
  const [y, m, day] = d.split('-').map(Number);
  return Date.UTC(y, m - 1, day) / DAY;
};

export interface Dot {
  key: string;
  date: IsoDate;
  value: Grosze;
  color: string;
  label: string;
}

const priceTick = (g: number, step: number) =>
  (g / 100).toLocaleString('uk-UA', { minimumFractionDigits: step < 100 ? 2 : 0, maximumFractionDigits: 2 });

/** Prices over time, one dot per purchase. The y axis spans the prices, not from zero: dots, not bars. */
export function PriceDots({
  dots,
  selected,
  onSelect,
}: {
  dots: Dot[];
  selected: string | null;
  onSelect: (key: string) => void;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const lo = Math.min(...dots.map((d) => d.value));
  const hi = Math.max(...dots.map((d) => d.value));
  const pad = Math.max((hi - lo) * 0.15, hi * 0.05, 1);
  const ticks = niceTicks(hi + pad, 4, Math.max(0, lo - pad));
  const yMin = ticks[0];
  const yMax = ticks[ticks.length - 1];
  const step = ticks.length > 1 ? ticks[1] - ticks[0] : 100;
  const days = dots.map((d) => dayNumber(d.date));
  const dMin = Math.min(...days);
  const dMax = Math.max(...days);
  const R = 5;
  const left = AXIS_W + R + 4;
  const right = width - R - 6;
  const x = (d: number) => (dMax === dMin ? (left + right) / 2 : left + ((d - dMin) / (dMax - dMin)) * (right - left));
  const base = TOP + PLOT_H;
  const y = (v: number) => base - ((v - yMin) / (yMax - yMin || 1)) * PLOT_H;
  const first = dots[0];
  const last = dots[dots.length - 1];
  const dateTick = (d: IsoDate) => `${monthShort(d.slice(0, 7))} ${d.slice(2, 4)}`;

  return (
    <div ref={ref} className={styles.chart}>
      {width > 0 && dots.length > 0 && (
        <svg width={width} height={base + 22} role="group" aria-label="Ціни по датах">
          {ticks.map((t) => (
            <g key={t}>
              <line className={styles.grid} x1={AXIS_W} x2={width} y1={y(t)} y2={y(t)} />
              <text className={styles.tick} x={AXIS_W - 6} y={y(t)} dy="0.32em" textAnchor="end">
                {priceTick(t, step)}
              </text>
            </g>
          ))}
          <text className={styles.tick} x={x(dayNumber(first.date))} y={base + 16} textAnchor="start">
            {dateTick(first.date)}
          </text>
          {last.date.slice(0, 7) !== first.date.slice(0, 7) && (
            <text className={styles.tick} x={x(dayNumber(last.date))} y={base + 16} textAnchor="end">
              {dateTick(last.date)}
            </text>
          )}
          {dots.map((d, i) => (
            <g key={d.key}>
              <circle
                className={styles.dot}
                data-selected={d.key === selected}
                cx={x(days[i])}
                cy={y(d.value)}
                r={d.key === selected ? R + 2 : R}
                fill={d.color}
              />
              <circle
                className={styles.hit}
                cx={x(days[i])}
                cy={y(d.value)}
                r={12}
                tabIndex={0}
                role="button"
                aria-pressed={d.key === selected}
                aria-label={d.label}
                onClick={() => onSelect(d.key)}
                onKeyDown={pressKeys(() => onSelect(d.key))}
              />
            </g>
          ))}
        </svg>
      )}
    </div>
  );
}
