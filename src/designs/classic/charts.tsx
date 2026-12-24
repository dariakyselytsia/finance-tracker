import { useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { monthShort, type IsoDate, type Month } from '../../data/dates';
import { toDisplay, type Grosze } from '../../data/money';
import { branches } from './branches';
import styles from './Charts.module.css';

/** Series colours, from the theme (Classic's checked with the dataviz palette validator against each Ledger's card). */
export const SERIES = {
  income: 'var(--series-income)',
  her: 'var(--her)',
  his: 'var(--his)',
  /** Stores in a price chart, most visited first, in the theme's colours; the rest share its grey. */
  stores: ['var(--cat-1)', 'var(--cat-2)', 'var(--cat-3)'],
  rest: 'var(--cat-rest)',
  /** Categories in a ring, in the window's order; each theme sets its own (checked with the palette validator). */
  categories: ['var(--cat-1)', 'var(--cat-2)', 'var(--cat-3)', 'var(--cat-4)', 'var(--cat-5)', 'var(--cat-6)'],
  /** The ring's "ще …" slice. */
  others: 'var(--cat-rest)',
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

/**
 * Axis label for an amount already in the Display currency's minor units:
 * "500", "1 000", "12 тис". Charts scale in those units, so ticks stay round.
 */
export function axisMoney(minor: number): string {
  const units = minor / 100;
  return Math.abs(units) >= 10_000 ? `${whole.format(units / 1000)} тис` : whole.format(units);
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
  /**
   * A `dashed` one shows a short dashed stroke, as its line is drawn. With a
   * `note` on any, each series takes its own row, the note after its label.
   */
  series: { key: string; label: string; color: string; dashed?: boolean; note?: string }[];
  shape?: 'rect' | 'dot';
}) {
  const notes = series.some((s) => s.note);
  return (
    <ul className={styles.legend} data-notes={notes}>
      {series.map((s) => (
        <li key={s.key}>
          <span
            className={styles.swatch}
            data-shape={s.dashed ? 'dash' : shape}
            style={s.dashed ? { color: s.color } : { background: s.color }}
            aria-hidden="true"
          />
          <span className={styles.legendLabel}>{s.label}</span>
          {notes && <span className={styles.legendNote}>{s.note}</span>}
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
  /** A dashed line across at this value, labelled "сер.". */
  average?: Grosze;
  /** The plot's height without the month names; smaller for a chart in a list. */
  plotHeight?: number;
}

const PLOT_H = 150;
const TOP = 8;
const AXIS_W = 44;
const LABELS_H = 30;
const GAP = 2;

/** Columns per month; a month is picked by tapping anywhere in its slot. */
export function MonthColumns({
  months,
  series: inGrosze,
  stacked = false,
  selected,
  onSelect,
  describe,
  average: averageGrosze,
  plotHeight = PLOT_H,
}: ColumnsProps) {
  const [ref, width] = useWidth<HTMLDivElement>();
  // Scaled in the Display currency, so the axis gets round numbers in it.
  const series = inGrosze.map((s) => ({ ...s, values: s.values.map(toDisplay) }));
  const average = averageGrosze === undefined ? undefined : toDisplay(averageGrosze);
  const n = months.length;
  const totals = months.map((_, i) => series.reduce((sum, s) => sum + s.values[i], 0));
  const max = Math.max(1, ...(stacked ? totals : series.flatMap((s) => s.values)));
  const ticks = niceTicks(max);
  const top = ticks[ticks.length - 1] || 1;
  const plotW = Math.max(0, width - AXIS_W);
  const slot = n ? plotW / n : 0;
  const base = TOP + plotHeight;
  const y = (v: number) => base - (v / top) * plotHeight;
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
                  <rect
                    className={styles.band}
                    x={x0 + 1}
                    y={TOP - 4}
                    width={slot - 2}
                    height={plotHeight + 4}
                    rx={6}
                  />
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
          {average !== undefined && average > 0 && (
            <g className={styles.average}>
              <line x1={AXIS_W} x2={width} y1={y(average)} y2={y(average)} />
              <text x={width - 2} y={y(average) - 4} textAnchor="end">
                сер. {axisMoney(average)}
              </text>
            </g>
          )}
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
  /** Dots of one series (a Store) are joined by a line. */
  series: string;
  date: IsoDate;
  value: Grosze;
  color: string;
  label: string;
}

/** Spans up to this many days get day ticks on the price chart. */
const DAY_TICKS_SPAN = 62;
/** The least room between the first and last date tick, so they don't overlap. */
const TICK_GAP = 64;

const priceTick = (g: number, step: number) =>
  (g / 100).toLocaleString('uk-UA', { minimumFractionDigits: step < 100 ? 2 : 0, maximumFractionDigits: 2 });

/**
 * Prices over time, one dot per purchase, each Store's joined by a line
 * from one day to the next: several purchases on one day branch out from the
 * day before and narrow back into the day after. The y axis spans the prices, not
 * from zero: dots, not bars.
 */
export function PriceDots({
  dots: given,
  selected,
  onSelect,
}: {
  dots: Dot[];
  selected: string | null;
  onSelect: (key: string) => void;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  // Scaled in the Display currency, so the axis gets round numbers in it.
  const dots = given.map((d) => ({ ...d, value: toDisplay(d.value) }));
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
  // Within about two months days say more than months: "4 гру", else "гру 26".
  const byDay = dMax - dMin <= DAY_TICKS_SPAN;
  const dateTick = (d: IsoDate) =>
    byDay ? `${Number(d.slice(8, 10))} ${monthShort(d.slice(0, 7))}` : `${monthShort(d.slice(0, 7))} ${d.slice(2, 4)}`;
  const showLast =
    dateTick(last.date) !== dateTick(first.date) && x(dayNumber(last.date)) - x(dayNumber(first.date)) >= TICK_GAP;

  const series = new Map<string, { color: string; byDay: Map<number, number[]> }>();
  dots.forEach((d, i) => {
    const s = series.get(d.series) ?? { color: d.color, byDay: new Map<number, number[]>() };
    s.byDay.set(days[i], [...(s.byDay.get(days[i]) ?? []), d.value]);
    series.set(d.series, s);
  });
  const paths = [...series].flatMap(([key, s]) => {
    const daysOf = [...s.byDay]
      .sort((a, b) => a[0] - b[0])
      .map(([day, vs]) => ({ day, vs: [...vs].sort((a, b) => a - b) }));
    const d = daysOf
      .slice(1)
      .flatMap((b, i) =>
        branches(daysOf[i].vs, b.vs).map(([u, v]) => `M${x(daysOf[i].day)},${y(u)}L${x(b.day)},${y(v)}`),
      )
      .join('');
    return d ? [{ key, color: s.color, d }] : [];
  });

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
          <text
            className={styles.tick}
            x={x(dayNumber(first.date))}
            y={base + 16}
            textAnchor={dMax === dMin ? 'middle' : 'start'}
          >
            {dateTick(first.date)}
          </text>
          {showLast && (
            <text className={styles.tick} x={x(dayNumber(last.date))} y={base + 16} textAnchor="end">
              {dateTick(last.date)}
            </text>
          )}
          {paths.map((p) => (
            <path key={p.key} className={styles.priceLine} d={p.d} style={{ stroke: p.color }} />
          ))}
          {dots.map((d, i) => (
            <g key={d.key}>
              <circle
                className={styles.dot}
                data-selected={d.key === selected}
                cx={x(days[i])}
                cy={y(d.value)}
                r={d.key === selected ? R + 2 : R}
                style={{ fill: d.color }}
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

export interface Slice {
  key: string;
  /** Slices of one group are picked together; a slice is its own group when left out. */
  group?: string;
  label: string;
  value: Grosze;
  color: string;
}

const RING = 184;
const RING_W = 26;

/** A point on a circle, clockwise from twelve o'clock. */
function polar(r: number, turn: number, size = RING): [number, number] {
  const a = turn * 2 * Math.PI - Math.PI / 2;
  return [size / 2 + r * Math.cos(a), size / 2 + r * Math.sin(a)];
}

/** One slice of a ring `size` across and `width` thick, from `from` to `to` turns. */
function arcPath(from: number, to: number, size = RING, width = RING_W): string {
  const outer = size / 2 - 1;
  const inner = outer - width;
  if (to - from >= 0.9999) to = from + 0.9999;
  const large = to - from > 0.5 ? 1 : 0;
  const [x1, y1] = polar(outer, from, size);
  const [x2, y2] = polar(outer, to, size);
  const [x3, y3] = polar(inner, to, size);
  const [x4, y4] = polar(inner, from, size);
  return `M${x1},${y1}A${outer},${outer} 0 ${large} 1 ${x2},${y2}L${x3},${y3}A${inner},${inner} 0 ${large} 0 ${x4},${y4}Z`;
}

/** A small ring to look at, not to touch: a card's preview of the month's shares. */
export function MiniRing({ slices, size = 64 }: { slices: Pick<Slice, 'key' | 'value' | 'color'>[]; size?: number }) {
  const total = slices.reduce((a, s) => a + s.value, 0);
  let at = 0;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true" className={styles.miniRing}>
      {total > 0 ? (
        slices.map((s) => {
          const from = at / total;
          at += s.value;
          return <path key={s.key} d={arcPath(from, at / total, size, size * 0.16)} style={{ fill: s.color }} />;
        })
      ) : (
        <path d={arcPath(0, 1, size, size * 0.16)} style={{ fill: 'var(--track, var(--line))' }} />
      )}
    </svg>
  );
}

/**
 * Shares of a whole as a ring, largest first from twelve o'clock, with the
 * total (or anything else) in the middle. Slices are split by a thin gap in
 * the card's colour; tapping one picks it.
 */
export function Ring({
  slices,
  selected,
  onSelect,
  children,
}: {
  slices: Slice[];
  selected: string | null;
  onSelect: (key: string | null) => void;
  children: ReactNode;
}) {
  const total = slices.reduce((a, s) => a + s.value, 0);
  const groupOf = (s: Slice) => s.group ?? s.key;
  // Where each slice starts, in turns; a gap is drawn only where one group meets another.
  const starts: number[] = [];
  slices.reduce((at, s) => (starts.push(at / total), at + s.value), 0);
  const gaps = slices.length > 1 ? starts.filter((_, i) => groupOf(slices[i]) !== groupOf(slices.at(i - 1)!)) : [];
  return (
    <div className={styles.ring}>
      <svg width={RING} height={RING} viewBox={`0 0 ${RING} ${RING}`} role="group" aria-label="Частки">
        {total > 0 &&
          [...new Set(slices.map(groupOf))].map((group) => (
            // Dimmed as one, so the hair where its shades overlap doesn't show.
            <g key={group} className={styles.sliceGroup} data-dim={selected !== null && selected !== group}>
              {slices.map((s, i) => {
                if (groupOf(s) !== group) return null;
                const end = starts[i] + s.value / total;
                // Within a group, a slice runs a hair under the next one, so no seam shows between the shades.
                const joined = i + 1 < slices.length && groupOf(slices[i + 1]) === group;
                const d = arcPath(starts[i], joined ? end + 0.004 : end);
                return (
                  <path
                    key={s.key}
                    d={d}
                    className={styles.slice}
                    style={{ fill: s.color }}
                    tabIndex={0}
                    role="button"
                    aria-label={`${s.label}: ${Math.round((s.value / total) * 100)}%`}
                    aria-pressed={selected === group}
                    onClick={() => onSelect(selected === group ? null : group)}
                    onKeyDown={pressKeys(() => onSelect(selected === group ? null : group))}
                  />
                );
              })}
            </g>
          ))}
        {gaps.map((t) => {
          const [x1, y1] = polar(RING / 2 - RING_W - 3, t);
          const [x2, y2] = polar(RING / 2 + 1, t);
          return <line key={t} x1={x1} y1={y1} x2={x2} y2={y2} className={styles.gap} />;
        })}
      </svg>
      <div className={styles.ringMiddle}>{children}</div>
    </div>
  );
}

export interface Line {
  key: string;
  label: string;
  color: string;
  /** One value per point; null leaves a gap (e.g. days still to come). */
  values: (number | null)[];
  /** Drawn dashed and thinner: a reference, like the usual month. */
  dashed?: boolean;
}

/**
 * Lines over evenly spaced points (days or months), with a light axis; a
 * point is picked by tapping anywhere in its slot. Below zero is drawn when
 * any value is negative, with zero marked.
 */
export function Lines({
  lines: given,
  labels,
  selected,
  onSelect,
  describe,
  tick = axisMoney,
  money = true,
  height = 130,
}: {
  lines: Line[];
  /** Under each point; null for no label there. */
  labels: (string | null)[];
  selected: number;
  onSelect: (i: number) => void;
  describe: (i: number) => string;
  /** An axis label from a value (for money, in the Display currency's minor units). */
  tick?: (v: number) => string;
  /** Values are grosze, scaled in the Display currency; else plain numbers (percent). */
  money?: boolean;
  height?: number;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const n = labels.length;
  const lines = money
    ? given.map((l) => ({ ...l, values: l.values.map((v) => (v === null ? null : toDisplay(v))) }))
    : given;
  const values = lines.flatMap((l) => l.values.filter((v): v is number => v !== null));
  const ticks = niceTicks(Math.max(1, ...values), 3, Math.min(0, ...values));
  const low = ticks[0];
  const high = ticks[ticks.length - 1] || 1;
  const plotW = Math.max(0, width - AXIS_W);
  const slot = n ? plotW / n : 0;
  const base = TOP + height;
  const x = (i: number) => AXIS_W + slot * (i + 0.5);
  const y = (v: number) => base - ((v - low) / (high - low || 1)) * height;
  const path = (vs: (number | null)[]) =>
    vs.reduce<string>(
      (d, v, i) => (v === null ? d : `${d}${i > 0 && vs[i - 1] !== null ? 'L' : 'M'}${x(i)},${y(v)}`),
      '',
    );

  return (
    <div ref={ref} className={styles.chart}>
      {width > 0 && (
        <svg width={width} height={base + 20} role="group" aria-label="Лінії">
          {ticks.map((t) => (
            <g key={t}>
              <line
                className={t === 0 && low < 0 ? styles.baseline : styles.grid}
                x1={AXIS_W}
                x2={width}
                y1={y(t)}
                y2={y(t)}
              />
              <text className={styles.tick} x={AXIS_W - 6} y={y(t)} dy="0.32em" textAnchor="end">
                {tick(t)}
              </text>
            </g>
          ))}
          <line className={styles.cursor} x1={x(selected)} x2={x(selected)} y1={TOP - 4} y2={base} />
          {lines.map((l) => (
            <path
              key={l.key}
              d={path(l.values)}
              className={styles.line}
              data-dashed={l.dashed ?? false}
              style={{ stroke: l.color }}
            />
          ))}
          {lines.map((l) => {
            const v = l.values[selected];
            return v === null || v === undefined ? null : (
              <circle key={l.key} className={styles.point} cx={x(selected)} cy={y(v)} r={4} style={{ fill: l.color }} />
            );
          })}
          {labels.map((label, i) =>
            label === null ? null : (
              <text
                key={i}
                className={styles.tick}
                data-selected={i === selected}
                x={x(i)}
                y={base + 15}
                textAnchor="middle"
              >
                {label}
              </text>
            ),
          )}
          {labels.map((_, i) => (
            <rect
              key={i}
              className={styles.hit}
              x={AXIS_W + i * slot}
              y={0}
              width={slot}
              height={base + 20}
              tabIndex={0}
              role="button"
              aria-pressed={i === selected}
              aria-label={describe(i)}
              onClick={() => onSelect(i)}
              onKeyDown={pressKeys(() => onSelect(i))}
            />
          ))}
        </svg>
      )}
    </div>
  );
}
