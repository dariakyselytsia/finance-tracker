import { useState, type ReactNode } from 'react';
import type { Category } from '../../data/categories';
import { addMonths, dateLabel, dateShort, monthLabel, monthOf, monthShort, today, type Month } from '../../data/dates';
import { debtTotals, type Debt } from '../../data/debts';
import { formatMoney, formatMoneyWhole } from '../../data/money';
import { percentChange, type TrendGroup } from '../../data/overview';
import type { PricePoint } from '../../data/prices';
import type { ComparableUnit } from '../../data/receipts';
import {
  dailyExpenses,
  debtTimeline,
  forecast,
  pace,
  priceChanges,
  priceIndex,
  recurringPayments,
  sharedContribution,
  topProducts,
  weekdayAverages,
  windowDays,
} from '../../data/stats';
import type { Transaction } from '../../data/transactions';
import { groupColor, namer, OWN_COLORS, shade } from './categoryNames';
import { axisMoney, Legend, Lines, Ring, SERIES, type Slice } from './charts';
import { ShareRow } from './MonthOverview';
import { PERSON_MARK } from './people';
import app from './App.module.css';
import ov from './Overview.module.css';

const share = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);
/** Whole units, for short lists. */
const rounded = formatMoneyWhole;
const PER: Record<ComparableUnit, string> = { kg: 'кг', l: 'л', pcs: 'шт' };
const WEEKDAYS = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'нд'];
const WEEKDAYS_LONG = ['понеділок', 'вівторок', 'середа', 'четвер', "п'ятниця", 'субота', 'неділя'];

/** "1 покупка", "3 покупки", "12 покупок". */
function purchases(n: number): string {
  const last = n % 10;
  const teen = n % 100 >= 11 && n % 100 <= 14;
  return `${n} ${!teen && last === 1 ? 'покупка' : !teen && last >= 2 && last <= 4 ? 'покупки' : 'покупок'}`;
}

/** Month names under a line chart: all of them when there's room, else every other from the last. */
const monthLabels = (months: readonly Month[]) =>
  months.map((m, i) => (months.length <= 7 || (months.length - 1 - i) % 2 === 0 ? monthShort(m) : null));

function Card({
  ledger,
  title,
  children,
  wide,
}: {
  ledger: string;
  title: string;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <section className={`${app.card} ${wide ? ov.wide : ''}`} data-ledger={ledger}>
      <h2 className={app.cardTitle}>{title}</h2>
      {children}
    </section>
  );
}

function Line2({
  label,
  value,
  color,
  tone,
  sub,
}: {
  label: string;
  value: string;
  color?: string;
  tone?: 'plus' | 'minus';
  sub?: boolean;
}) {
  return (
    <div className={ov.row} data-sub={sub}>
      <span className={ov.rowLabel}>
        {color && <span className={ov.key} style={{ background: color }} aria-hidden="true" />}
        {label}
      </span>
      <span className={ov.rowValue} data-tone={tone}>
        {value}
      </span>
    </div>
  );
}

/** The picked month spent day by day, against the usual month. */
export function PaceCard({
  ledger,
  txs,
  months,
  selected,
}: {
  ledger: string;
  txs: Transaction[];
  months: Month[];
  selected: number;
}) {
  const month = months[selected];
  const p = pace(txs, months, selected, today());
  const f = forecast(p);
  const lastDay = p.now.reduce<number>((a, v, i) => (v === null ? a : i), 0);
  const end = p.now.length - 1;
  const [day, setDay] = useState<number | null>(null);
  const d = day ?? lastDay;
  const now = p.now[d];
  const ahead = now === null ? (f?.line[d] ?? null) : null;
  const usual = p.usual?.[d] ?? null;
  const shown = now ?? ahead;
  const change = usual && shown !== null ? percentChange(usual, shown) : null;
  const lines = [
    { key: 'now', label: 'цей місяць', note: 'з 1-го до сьогодні', color: 'var(--accent)', values: p.now },
    ...(f
      ? [
          {
            key: 'forecast',
            label: 'прогноз',
            note: p.usual ? 'витрачене + звичне до кінця' : 'за середнім на день досі',
            color: 'var(--accent)',
            values: f.line,
            dashed: true,
          },
        ]
      : []),
    ...(p.usual
      ? [
          {
            key: 'usual',
            label: 'звичний',
            note: `середнє за ${p.usualMonths === 1 ? 'попередній місяць' : `${p.usualMonths} попередні місяці`}`,
            color: 'var(--muted)',
            values: p.usual,
            dashed: true,
          },
        ]
      : []),
  ];
  const date = (i: number) => `${month}-${String(i + 1).padStart(2, '0')}`;
  const valueAt = (i: number) =>
    p.now[i] !== null ? formatMoney(p.now[i]!) : f ? `прогноз ≈ ${formatMoneyWhole(f.line[i]!)}` : 'ще попереду';

  return (
    <Card ledger={ledger} title="Темп витрат">
      <p className={ov.hint}>
        Скільки витрачено з початку місяця, день за днем.{!p.usual && ' Порівняти ще немає з чим.'}
      </p>
      <Legend series={lines} />
      <Lines
        key={month}
        lines={lines}
        labels={p.now.map((_, i) => (i === 0 || (i + 1) % 5 === 0 ? String(i + 1) : null))}
        selected={d}
        onSelect={setDay}
        describe={(i) => `${dateLabel(date(i))}: ${valueAt(i)}`}
      />
      <div className={ov.readout} aria-live="polite">
        <div className={ov.readoutHead}>
          <span>до {dateLabel(date(d))}</span>
          {change !== null && (
            <span className={ov.change}>
              {Math.abs(change) < 5 ? 'як звичайно' : `${change > 0 ? '↑' : '↓'} ${Math.abs(change)}% від звичного`}
            </span>
          )}
        </div>
        {ahead !== null ? (
          <Line2 label="За прогнозом" value={`≈ ${formatMoneyWhole(ahead)}`} color="var(--accent)" />
        ) : (
          <Line2 label="Витрачено" value={now === null ? 'ще попереду' : formatMoney(now)} color="var(--accent)" />
        )}
        {usual !== null && <Line2 label="Звичайно на цей день" value={formatMoney(usual)} color="var(--muted)" />}
        {f && d !== end && <Line2 label="На кінець місяця" value={`≈ ${formatMoneyWhole(f.end)}`} />}
      </div>
    </Card>
  );
}

/** The picked month as a calendar: deeper colour on the days more was spent. */
export function CalendarCard({ ledger, txs, month }: { ledger: string; txs: Transaction[]; month: Month }) {
  const days = dailyExpenses(txs, month);
  const now = today();
  const [y, m] = month.split('-').map(Number);
  const offset = (new Date(y, m - 1, 1).getDay() + 6) % 7;
  const max = Math.max(1, ...days);
  const date = (i: number) => `${month}-${String(i + 1).padStart(2, '0')}`;
  const past = days.filter((_, i) => date(i) <= now);
  const biggest = days.indexOf(Math.max(...days));
  const [picked, setPicked] = useState<number | null>(null);

  return (
    <Card ledger={ledger} title="Календар витрат">
      <div className={ov.calendar} role="grid" aria-label="Витрати по днях">
        {WEEKDAYS.map((w) => (
          <span key={w} className={ov.calHead} role="columnheader">
            {w}
          </span>
        ))}
        {Array.from({ length: offset }, (_, i) => (
          <span key={`gap${i}`} />
        ))}
        {days.map((v, i) => {
          const strength = v > 0 ? Math.round(15 + (v / max) * 85) : 0;
          return (
            <button
              key={i}
              type="button"
              role="gridcell"
              className={ov.calDay}
              data-future={date(i) > now}
              data-strong={strength > 55}
              aria-pressed={picked === i}
              aria-label={`${dateLabel(date(i))}: ${formatMoney(v)}`}
              style={{ background: v > 0 ? `color-mix(in srgb, var(--accent) ${strength}%, var(--bg))` : undefined }}
              onClick={() => setPicked(picked === i ? null : i)}
            >
              {i + 1}
            </button>
          );
        })}
      </div>
      <div className={ov.readout} aria-live="polite">
        {picked !== null ? (
          <Line2 label={dateLabel(date(picked))} value={formatMoney(days[picked])} color="var(--accent)" />
        ) : days[biggest] > 0 ? (
          <Line2
            label={`Найбільше: ${dateLabel(date(biggest))}`}
            value={formatMoney(days[biggest])}
            color="var(--accent)"
          />
        ) : (
          <Line2 label="Витрат ще немає" value="—" />
        )}
        {past.length > 0 && (
          <Line2
            label="У середньому за день"
            value={formatMoney(Math.round(past.reduce((a, v) => a + v, 0) / past.length))}
            sub
          />
        )}
      </div>
    </Card>
  );
}

/** Which weekdays cost most, on average over the window. */
export function WeekdaysCard({ ledger, txs, months }: { ledger: string; txs: Transaction[]; months: Month[] }) {
  const [from, to] = windowDays(months, today());
  const week = weekdayAverages(txs, from, to);
  const max = Math.max(1, ...week.map((w) => w.average));
  const top = week.findIndex((w) => w.average === max);
  return (
    <Card ledger={ledger} title="Дні тижня">
      <p className={ov.hint}>Скільки в середньому витрачається за такий день, за ці місяці.</p>
      <ul className={ov.bars}>
        {week.map((w, i) => (
          <li key={i} className={ov.barRow} aria-label={`${WEEKDAYS_LONG[i]}: ${formatMoney(w.average)}`}>
            <span className={ov.barLabel} data-top={i === top}>
              {WEEKDAYS[i]}
            </span>
            <span className={ov.barTrack} aria-hidden="true">
              <span style={{ width: `${(w.average / max) * 100}%` }} data-top={i === top} />
            </span>
            <span className={ov.barValue}>{rounded(w.average)}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** The window's expenses by Category as a ring, like the month's in the Overview. */
export function YearRingCard({
  ledger,
  groups,
  name,
  isShared,
  months,
}: {
  ledger: string;
  groups: TrendGroup[];
  name: (g: TrendGroup) => string;
  isShared: boolean;
  months: Month[];
}) {
  const [picked, setPicked] = useState<string | null>(null);
  const [restOpen, setRestOpen] = useState(false);
  const spent = groups.filter((g) => g.total > 0);
  const total = spent.reduce((a, g) => a + g.total, 0);
  const own = spent.filter((g) => groups.indexOf(g) < OWN_COLORS);
  const rest = spent.filter((g) => groups.indexOf(g) >= OWN_COLORS);
  const restTotal = rest.reduce((a, g) => a + g.total, 0);
  const split = (g: TrendGroup) => !isShared && g.parts.filter((p) => p.total > 0).length > 1;
  const slices: Slice[] = own.flatMap((g) => {
    const color = groupColor(groups.indexOf(g));
    return g.parts
      .filter((p) => p.total > 0)
      .map((p) => ({
        key: p.key,
        group: g.key,
        label: name(g),
        value: p.total,
        color: split(g) && p.ledger === 'shared' ? shade(color) : color,
      }));
  });
  if (rest.length) slices.push({ key: 'others', label: `ще ${rest.length}`, value: restTotal, color: SERIES.others });
  const chosen =
    picked === 'others' ? { label: `ще ${rest.length}`, value: restTotal } : own.find((g) => g.key === picked);
  if (total === 0) return null;

  return (
    <Card ledger={ledger} title="Куди йшли гроші за рік">
      <p className={ov.hint}>
        Усі витрати за {months.length === 1 ? 'місяць' : `${months.length} міс.`} по категоріях.
      </p>
      <div className={ov.ringLayout}>
        <Ring
          slices={slices}
          selected={picked}
          onSelect={(key) => {
            setPicked(key);
            setRestOpen(key === 'others');
          }}
        >
          {chosen ? (
            <>
              <span className={ov.ringLabel}>{'label' in chosen ? chosen.label : name(chosen)}</span>
              <span className={ov.ringValue}>{rounded('value' in chosen ? chosen.value : chosen.total)}</span>
              <span className={ov.ringLabel}>{share('value' in chosen ? chosen.value : chosen.total, total)}%</span>
            </>
          ) : (
            <>
              <span className={ov.ringLabel}>витрачено</span>
              <span className={ov.ringValue}>{rounded(total)}</span>
              <span className={ov.ringLabel}>за {months.length} міс.</span>
            </>
          )}
        </Ring>
        <ul className={ov.shares}>
          {own.map((g) => (
            <ShareRow
              key={g.key}
              color={groupColor(groups.indexOf(g))}
              name={name(g)}
              shared={!isShared && g.parts.every((p) => p.ledger === 'shared')}
              parts={
                split(g)
                  ? g.parts.map((p) => ({
                      label: p.ledger === 'shared' ? 'спільне' : 'особисте',
                      amount: p.total,
                      color:
                        p.ledger === 'shared' ? shade(groupColor(groups.indexOf(g))) : groupColor(groups.indexOf(g)),
                    }))
                  : undefined
              }
              amount={g.total}
              pct={share(g.total, total)}
              dim={picked !== null && picked !== g.key}
              pressed={picked === g.key}
              onClick={() => setPicked(picked === g.key ? null : g.key)}
            />
          ))}
          {rest.length > 0 && (
            <ShareRow
              color={SERIES.others}
              name={`ще ${rest.length} ${restOpen ? '▴' : '▾'}`}
              amount={restTotal}
              pct={share(restTotal, total)}
              dim={picked !== null && picked !== 'others'}
              pressed={restOpen}
              onClick={() => {
                setRestOpen(!restOpen);
                setPicked(restOpen ? null : 'others');
              }}
            />
          )}
          {restOpen &&
            rest.map((g) => (
              <ShareRow
                key={g.key}
                sub
                name={name(g)}
                shared={!isShared && g.parts.every((p) => p.ledger === 'shared')}
                amount={g.total}
                pct={share(g.total, total)}
              />
            ))}
        </ul>
      </div>
    </Card>
  );
}

/** Payments that come back every month, found from the window's Expenses. */
export function RecurringCard({
  ledger,
  txs,
  months,
  categories,
}: {
  ledger: string;
  txs: Transaction[];
  months: Month[];
  categories: Category[];
}) {
  const found = recurringPayments(txs, months);
  const name = namer(categories);
  const total = found.reduce((a, r) => a + r.amount, 0);
  return (
    <Card ledger={ledger} title="Регулярні платежі">
      <p className={ov.hint}>
        Те, що повторюється щомісяця на схожу суму, з тією самою категорією й нотаткою. Знайдено автоматично.
      </p>
      {found.length === 0 ? (
        <p className={app.cardText}>Поки нічого не повторювалося хоча б три місяці.</p>
      ) : (
        <>
          <ul className={ov.list}>
            {found.map((r) => {
              const category = name(r);
              return (
                <li key={r.key} className={ov.listRow}>
                  <span className={ov.listMain}>
                    <span className={ov.listName}>{r.note || category}</span>
                    <span className={ov.listMeta}>
                      {r.note ? `${category} · ` : ''}
                      {r.months} міс. · востаннє {dateShort(r.last)}
                    </span>
                  </span>
                  <span className={ov.rowValue}>{formatMoney(r.amount)}</span>
                </li>
              );
            })}
          </ul>
          <div className={ov.readout}>
            <Line2 label="Разом щомісяця, приблизно" value={formatMoney(total)} color="var(--accent)" />
          </div>
        </>
      )}
    </Card>
  );
}

/** Shared Ledger: what each put in month by month, settled through Debts from Splits. */
export function ContributionCard({
  txs,
  debts,
  months,
  selected,
  onPick,
}: {
  txs: Transaction[];
  debts: Debt[];
  months: Month[];
  selected: number;
  onPick: (i: number) => void;
}) {
  const sums = sharedContribution(txs, debts, months);
  const s = sums[selected];
  const open = debtTotals(debts.filter((d) => d.linked));
  const lines = [
    { key: 'her', label: `${PERSON_MARK.her} внесла`, color: SERIES.her, values: sums.map((x) => x.her) },
    { key: 'his', label: `${PERSON_MARK.his} вніс`, color: SERIES.his, values: sums.map((x) => x.his) },
  ];
  const more = s.her - s.his;
  const total = sums.reduce((a, x) => ({ her: a.her + x.her, his: a.his + x.his }), { her: 0, his: 0 });
  return (
    <Card ledger="shared" title="Внесок у спільне">
      <p className={ov.hint}>
        Що кожен вніс у спільне за місяць: заплачене за спільні витрати, плюс борги за поділи, які він повернув (або
        списав), мінус повернені йому.
      </p>
      <Legend series={lines} />
      <Lines
        lines={lines}
        labels={monthLabels(months)}
        selected={selected}
        onSelect={onPick}
        describe={(i) =>
          `${monthShort(months[i])}: ${PERSON_MARK.her} ${formatMoney(sums[i].her)}, ${PERSON_MARK.his} ${formatMoney(sums[i].his)}`
        }
      />
      <div className={ov.readout} aria-live="polite">
        <div className={ov.readoutHead}>
          <span>{monthLabel(months[selected])}</span>
          {more !== 0 && (
            <span className={ov.change}>
              {more > 0 ? PERSON_MARK.her : PERSON_MARK.his} на {rounded(Math.abs(more))} більше
            </span>
          )}
        </div>
        <Line2 label={lines[0].label} value={formatMoney(s.her)} color={SERIES.her} />
        <Line2 label={lines[1].label} value={formatMoney(s.his)} color={SERIES.his} />
        <Line2
          label={`за ці місяці: ${PERSON_MARK.her} ${rounded(total.her)} · ${PERSON_MARK.his} ${rounded(total.his)}`}
          value=""
          sub
        />
        {(open.her > 0 || open.his > 0) && (
          <Line2
            label={`ще не повернено з поділів: ${[
              open.her > 0 ? `${PERSON_MARK.her} ${rounded(open.her)}` : '',
              open.his > 0 ? `${PERSON_MARK.his} ${rounded(open.his)}` : '',
            ]
              .filter(Boolean)
              .join(' · ')}`}
            value=""
            sub
          />
        )}
      </div>
    </Card>
  );
}

/** Who owed whom at the end of each month. */
export function DebtsTimelineCard({
  debts,
  months,
  selected,
  onPick,
}: {
  debts: Debt[];
  months: Month[];
  selected: number;
  onPick: (i: number) => void;
}) {
  const timeline = debtTimeline(debts, months);
  // Above zero he owes her, below she owes him.
  const net = timeline.map((t) => t.his - t.her);
  const t = timeline[selected];
  const n = net[selected];
  if (timeline.every((x) => x.her === 0 && x.his === 0)) return null;
  return (
    <Card ledger="shared" title="Борги в часі">
      <p className={ov.hint}>
        Хто кому був винен наприкінці місяця, після взаємного заліку: вище нуля {PERSON_MARK.his} винен{' '}
        {PERSON_MARK.her}, нижче — {PERSON_MARK.her} винна {PERSON_MARK.his}.
      </p>
      <Lines
        lines={[{ key: 'net', label: 'борг', color: 'var(--accent)', values: net }]}
        labels={monthLabels(months)}
        selected={selected}
        onSelect={onPick}
        tick={(v) => (v === 0 ? '0' : `${v > 0 ? PERSON_MARK.his : PERSON_MARK.her} ${axisMoney(Math.abs(v))}`)}
        describe={(i) => `${monthShort(months[i])}: ${net[i] === 0 ? 'ніхто нікому' : formatMoney(Math.abs(net[i]))}`}
      />
      <div className={ov.readout} aria-live="polite">
        <div className={ov.readoutHead}>
          <span>кінець {monthShort(months[selected])}</span>
        </div>
        <Line2
          label={
            n === 0
              ? 'Ніхто нікому не винен'
              : n > 0
                ? `${PERSON_MARK.his} винен ${PERSON_MARK.her}`
                : `${PERSON_MARK.her} винна ${PERSON_MARK.his}`
          }
          value={n === 0 ? '—' : formatMoney(Math.abs(n))}
          color="var(--accent)"
        />
        {t.her > 0 && t.his > 0 && (
          <Line2
            label={`${PERSON_MARK.his} винен ${rounded(t.his)} − ${PERSON_MARK.her} винна ${rounded(t.her)}`}
            value=""
            sub
          />
        )}
      </div>
    </Card>
  );
}

const TOP_PRODUCTS = 10;

/** What went on each product over the last twelve months, biggest first. */
export function TopProductsCard({ points }: { points: PricePoint[] }) {
  const [all, setAll] = useState(false);
  const from = `${addMonths(monthOf(today()), -11)}-01`;
  const list = topProducts(points, from);
  const shown = all ? list : list.slice(0, TOP_PRODUCTS);
  const max = Math.max(1, ...list.map((p) => p.total));
  if (list.length === 0) return null;
  return (
    <Card ledger="shared" title="Топ продуктів">
      <p className={ov.hint}>
        На що з продуктів пішло найбільше за останні 12 місяців, з чеків і витрат із продуктами.
      </p>
      <ul className={ov.bars}>
        {shown.map((p, i) => (
          <li key={p.name} className={ov.productRow}>
            <span className={ov.productHead}>
              <span className={ov.listName}>{p.name}</span>
              <span className={ov.rowValue}>{formatMoney(p.total)}</span>
            </span>
            <span className={ov.barTrack} aria-hidden="true">
              <span style={{ width: `${(p.total / max) * 100}%` }} data-top={i === 0} />
            </span>
            <span className={ov.listMeta}>{purchases(p.count)}</span>
          </li>
        ))}
      </ul>
      {list.length > TOP_PRODUCTS && (
        <button type="button" className={ov.more} onClick={() => setAll(!all)}>
          {all ? 'менше' : `усі ${list.length}`}
        </button>
      )}
    </Card>
  );
}

const percent = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toLocaleString('uk-UA')}%`;

/** Personal inflation: what you buy again, against its price the first time. */
export function InflationCard({ points }: { points: PricePoint[] }) {
  const current = monthOf(today());
  const firstMonth = points.reduce((a, p) => (monthOf(p.date) < a ? monthOf(p.date) : a), current);
  const months = Array.from({ length: 12 }, (_, i) => addMonths(current, i - 11)).filter((m) => m >= firstMonth);
  const index = priceIndex(points, months);
  const last = index.reduce<number>((a, v, i) => (v === null ? a : i), -1);
  const [picked, setPicked] = useState<number | null>(null);
  const changes = priceChanges(points);
  const up = changes.filter((c) => c.change > 0).slice(0, 3);
  const down = changes
    .filter((c) => c.change < 0)
    .reverse()
    .slice(0, 3);
  const i = picked ?? last;

  return (
    <Card ledger="shared" title="Особиста інфляція">
      <p className={ov.hint}>
        Наскільки дорожчим стало те, що ви купуєте знову, порівняно з першою покупкою. Що частіше й дорожче купуєте
        продукт, то більше він важить.
      </p>
      {last < 0 ? (
        <p className={app.cardText}>Ще замало повторних покупок, щоб порівняти ціни.</p>
      ) : (
        <>
          <Lines
            lines={[{ key: 'index', label: 'ціни', color: 'var(--accent)', values: index }]}
            labels={monthLabels(months)}
            selected={i}
            onSelect={setPicked}
            tick={percent}
            money={false}
            describe={(m) =>
              `${monthShort(months[m])}: ${index[m] === null ? 'немає з чим порівняти' : percent(index[m]!)}`
            }
            height={110}
          />
          <div className={ov.readout} aria-live="polite">
            <Line2
              label={`${monthShort(months[i])}: ціни від перших покупок`}
              value={index[i] === null ? '—' : percent(index[i]!)}
              tone={index[i] === null ? undefined : index[i]! > 0 ? 'minus' : index[i]! < 0 ? 'plus' : undefined}
              color="var(--accent)"
            />
          </div>
          {(up.length > 0 || down.length > 0) && (
            <ul className={ov.list}>
              {[...up, ...down].map((c) => (
                <li key={`${c.name}|${c.unit}`} className={ov.listRow}>
                  <span className={ov.listMain}>
                    <span className={ov.listName}>{c.name}</span>
                    <span className={ov.listMeta}>
                      {formatMoney(c.first)}/{PER[c.unit]} → {formatMoney(c.last)}/{PER[c.unit]} · з{' '}
                      {dateShort(c.firstDate)}
                    </span>
                  </span>
                  <span className={ov.usualChange} data-tone={c.change > 0 ? 'minus' : 'plus'}>
                    {c.change > 0 ? '↑' : '↓'} {Math.abs(c.change)}%
                  </span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </Card>
  );
}
