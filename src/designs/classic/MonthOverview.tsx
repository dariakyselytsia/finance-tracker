import { useState } from 'react';
import type { Firestore } from 'firebase/firestore';
import { categoryName, type Category } from '../../data/categories';
import { addMonths, monthLabel, monthOf, today, type Month } from '../../data/dates';
import { formatMoney } from '../../data/money';
import {
  monthCategories,
  percentChange,
  USUAL_MONTHS,
  type MonthCategory,
  type MonthPart,
  type MonthSummary,
} from '../../data/overview';
import { forecast, pace, type Forecast } from '../../data/stats';
import { categoryLedger } from '../../data/transactions';
import type { LedgerId } from '../../data/types';
import { useOverview } from '../../hooks/useOverview';
import { Ring, SERIES, type Slice } from './charts';
import { IncomeBreakdown } from './Deductions';
import { ForecastLine } from './Forecast';
import { PERSON_MARK } from './people';
import app from './App.module.css';
import ledgerStyles from './Ledger.module.css';
import styles from './Sheet.module.css';
import ov from './Overview.module.css';
import { byName, groupColor, namer, OWN_COLORS as OWN_SLICES, shade } from './categoryNames';

/** Rows shown in "compared with the usual" before "усі". */
const USUAL_ROWS = 8;
const OTHERS = 'others';

const signed = (g: number) => `${g < 0 ? '−' : g > 0 ? '+' : ''}${formatMoney(Math.abs(g))}`;
const share = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

/** A Category to open: one, or a personal and a shared one of the same name. */
export type CategoryRef = { ledger: LedgerId; id: string };

/** One month of a Ledger: its totals, where the money went, and how that compares with the usual. */
export function MonthOverview({
  db,
  ledger,
  start,
  hideShared,
  categories,
  onOpenCategory,
}: {
  db: Firestore;
  ledger: LedgerId;
  start: Month;
  hideShared: boolean;
  categories: Category[];
  /** Opens the picked row's Category sheet, the same as from the Ledger's bars. */
  onOpenCategory?: (refs: CategoryRef[]) => void;
}) {
  const [month, setMonth] = useState(start);
  const [picked, setPicked] = useState<string | null>(null);
  const [restOpen, setRestOpen] = useState(false);
  const state = useOverview(db, ledger, month, hideShared, categories);
  const isShared = ledger === 'shared';
  const current = monthOf(today());
  const first = state.status === 'ready' ? state.first : null;
  const go = (to: Month) => {
    setMonth(to);
    setPicked(null);
    setRestOpen(false);
  };

  const nav = (
    <div className={ledgerStyles.monthBar}>
      <button
        type="button"
        className={ledgerStyles.arrow}
        aria-label="Попередній місяць"
        disabled={!first || month <= first}
        onClick={() => go(addMonths(month, -1))}
      >
        ←
      </button>
      <h3 className={ov.period}>{monthLabel(month)}</h3>
      <button
        type="button"
        className={ledgerStyles.arrow}
        aria-label="Наступний місяць"
        disabled={month >= current}
        onClick={() => go(addMonths(month, 1))}
      >
        →
      </button>
    </div>
  );

  if (state.status === 'loading')
    return (
      <>
        {nav}
        <p className={app.muted}>завантаження…</p>
      </>
    );
  if (state.status === 'error') return <p className={styles.problem}>Не вдалося завантажити: {state.message}</p>;

  const i = state.months.length - 1;
  const s = state.summaries[i];
  const f = month === current ? forecast(pace(state.txs, state.months, i, today())) : null;
  const partName = namer(categories);
  // A personal and a shared Category of the same name read as one.
  const rows = monthCategories(state.trends, i, byName(partName));
  const nameOf = (c: MonthCategory) => partName(c.parts[0]);
  const colorOf = (c: MonthCategory) => groupColor(c.order);
  // Only told apart when both parts are there; a shared-only Category has its badge.
  const split = (c: MonthCategory) => !isShared && c.parts.filter((p) => p.amount > 0).length > 1;
  const partColor = (c: MonthCategory, p: MonthPart) =>
    split(c) && p.ledger === 'shared' ? shade(colorOf(c)) : colorOf(c);

  const spent = rows.filter((c) => c.amount > 0);
  const own = spent.filter((c) => c.order < OWN_SLICES);
  const rest = spent.filter((c) => c.order >= OWN_SLICES);
  const slices: Slice[] = own.flatMap((c) =>
    c.parts
      .filter((p) => p.amount > 0)
      .map((p) => ({
        key: p.key,
        group: c.key,
        label: c.parts.length > 1 ? `${nameOf(c)} (${p.ledger === 'shared' ? 'спільне' : 'особисте'})` : nameOf(c),
        value: p.amount,
        color: partColor(c, p),
      })),
  );
  if (rest.length)
    slices.push({
      key: OTHERS,
      label: `ще ${rest.length}`,
      value: rest.reduce((a, c) => a + c.amount, 0),
      color: SERIES.others,
    });
  const total = spent.reduce((a, c) => a + c.amount, 0);
  const chosenRow = picked ? spent.find((c) => c.key === picked) : null;
  const refsOf = (c: MonthCategory): CategoryRef[] =>
    c.parts.flatMap((p) => (p.ledger && p.categoryId ? [{ ledger: p.ledger, id: p.categoryId }] : []));
  const countOf = (c: MonthCategory) => {
    const refs = refsOf(c);
    return state.txs.filter(
      (t) =>
        t.kind === 'expense' &&
        monthOf(t.date) === month &&
        refs.some((r) => r.ledger === categoryLedger(t) && r.id === t.categoryId),
    ).length;
  };
  const chosen = chosenRow
    ? { label: nameOf(chosenRow), value: chosenRow.amount }
    : picked
      ? slices.find((x) => x.key === picked)
      : null;

  return (
    <>
      {nav}
      <Totals
        s={s}
        isShared={isShared}
        forecast={f && { month, f }}
        nameOf={(id) => categoryName(categories, ledger, id)}
      />

      {total === 0 ? (
        <p className={app.cardText}>У {monthLabel(month).toLowerCase()} ще немає витрат.</p>
      ) : (
        <section className={ov.section} aria-label="Куди пішли гроші">
          <h3 className={ov.heading}>Куди пішли гроші</h3>
          <div className={ov.ringLayout}>
            <div className={ov.ringSide}>
              <Ring
                slices={slices}
                selected={picked}
                onSelect={(key) => {
                  setPicked(key);
                  setRestOpen(key === OTHERS);
                }}
              >
                {chosen ? (
                  <>
                    <span className={ov.ringLabel}>{chosen.label}</span>
                    <span className={ov.ringValue}>{formatMoney(chosen.value)}</span>
                    <span className={ov.ringLabel}>{share(chosen.value, total)}%</span>
                  </>
                ) : (
                  <>
                    <span className={ov.ringLabel}>витрачено</span>
                    <span className={ov.ringValue}>{formatMoney(total)}</span>
                    <span className={ov.ringLabel}>
                      {spent.length} {spent.length === 1 ? 'категорія' : spent.length < 5 ? 'категорії' : 'категорій'}
                    </span>
                  </>
                )}
              </Ring>
              {chosenRow && onOpenCategory && refsOf(chosenRow).length > 0 && (
                <ChosenCard
                  name={nameOf(chosenRow)}
                  amount={chosenRow.amount}
                  pct={share(chosenRow.amount, total)}
                  parts={split(chosenRow) ? chosenRow.parts : null}
                  count={countOf(chosenRow)}
                  onOpen={() => onOpenCategory(refsOf(chosenRow))}
                />
              )}
            </div>
            <ul className={ov.shares}>
              {own.map((c) => (
                <ShareRow
                  key={c.key}
                  color={partColor(c, c.parts[0])}
                  name={nameOf(c)}
                  shared={!isShared && c.parts.length === 1 && c.parts[0].ledger === 'shared'}
                  parts={
                    split(c)
                      ? c.parts.map((p) => ({
                          label: p.ledger === 'shared' ? 'спільне' : 'особисте',
                          amount: p.amount,
                          color: partColor(c, p),
                        }))
                      : undefined
                  }
                  amount={c.amount}
                  pct={share(c.amount, total)}
                  dim={picked !== null && picked !== c.key}
                  pressed={picked === c.key}
                  onClick={() => setPicked(picked === c.key ? null : c.key)}
                />
              ))}
              {rest.length > 0 && (
                <ShareRow
                  color={SERIES.others}
                  name={`ще ${rest.length} ${restOpen ? '▴' : '▾'}`}
                  amount={rest.reduce((a, c) => a + c.amount, 0)}
                  pct={share(
                    rest.reduce((a, c) => a + c.amount, 0),
                    total,
                  )}
                  dim={picked !== null && picked !== OTHERS}
                  pressed={restOpen}
                  onClick={() => {
                    setRestOpen(!restOpen);
                    setPicked(restOpen ? null : OTHERS);
                  }}
                />
              )}
              {restOpen &&
                rest.map((c) => (
                  <ShareRow
                    key={c.key}
                    sub
                    name={nameOf(c)}
                    shared={!isShared && c.parts.length === 1 && c.parts[0].ledger === 'shared'}
                    amount={c.amount}
                    pct={share(c.amount, total)}
                    pressed={picked === c.key}
                    onClick={() => setPicked(picked === c.key ? OTHERS : c.key)}
                  />
                ))}
            </ul>
          </div>
        </section>
      )}

      {i > 0 && rows.length > 0 && <Usual rows={rows} months={Math.min(USUAL_MONTHS, i)} nameOf={nameOf} />}
    </>
  );
}

/** The picked Category under the ring: its sum, its parts, and the way to its Expenses. */
function ChosenCard({
  name,
  amount,
  pct,
  parts,
  count,
  onOpen,
}: {
  name: string;
  amount: number;
  pct: number;
  /** Personal and shared, when both are there. */
  parts: MonthPart[] | null;
  count: number;
  onOpen: () => void;
}) {
  return (
    <div className={`${ov.readout} ${ov.chosen}`} aria-live="polite">
      <div className={ov.readoutHead}>
        <span>
          {name} · {pct}%
        </span>
        <span>{formatMoney(amount)}</span>
      </div>
      <span className={ov.chosenMeta}>
        {parts &&
          parts
            .filter((p) => p.amount > 0)
            .map((p) => `${p.ledger === 'shared' ? 'спільне' : 'особисте'} ${formatMoney(p.amount)}`)
            .join(' · ') + ' · '}
        {count} {count === 1 ? 'витрата' : count >= 2 && count <= 4 ? 'витрати' : 'витрат'}
      </span>
      <button type="button" className={`${app.buttonPrimary} ${ov.chosenOpen}`} onClick={onOpen}>
        Витрати категорії ›
      </button>
    </div>
  );
}

/** A Category's share of the month, in the list beside the ring; `sub` rows are those inside "ще …". */
export function ShareRow({
  color,
  name,
  shared = false,
  parts,
  amount,
  pct,
  dim = false,
  pressed,
  sub = false,
  onClick,
}: {
  color?: string;
  name: string;
  shared?: boolean;
  /** A personal and a shared part, each with its shade. */
  parts?: { label: string; amount: number; color: string }[];
  amount: number;
  pct: number;
  dim?: boolean;
  pressed?: boolean;
  sub?: boolean;
  onClick?: () => void;
}) {
  const inner = (
    <>
      {color && <span className={ov.shareDot} style={{ background: color }} aria-hidden="true" />}
      <span className={ov.shareName}>
        {name}
        {shared && <span className={ledgerStyles.badge}>спільна</span>}
      </span>
      <span className={ov.rowValue}>{formatMoney(amount)}</span>
      <span className={ov.sharePct}>{pct}%</span>
      {parts && (
        <span className={ov.shareParts}>
          {parts.map((p) => (
            <span key={p.label}>
              <span className={ov.partDot} style={{ background: p.color }} aria-hidden="true" />
              {p.label} {formatMoney(p.amount)}
            </span>
          ))}
        </span>
      )}
    </>
  );
  return (
    <li data-sub={sub}>
      {onClick ? (
        <button type="button" className={ov.shareRow} data-dim={dim} aria-pressed={pressed} onClick={onClick}>
          {inner}
        </button>
      ) : (
        <div className={ov.shareRow}>{inner}</div>
      )}
    </li>
  );
}

/** The month's totals as tiles, with how much of the income was spent (or who paid what). */
function Totals({
  s,
  isShared,
  forecast,
  nameOf,
}: {
  s: MonthSummary;
  isShared: boolean;
  /** Where the month still going ends at its pace. */
  forecast: { month: Month; f: Forecast } | null;
  nameOf: (id: string) => string;
}) {
  const ahead = forecast && (
    <div className={ov.tilesNote}>
      <ForecastLine month={forecast.month} f={forecast.f} />
    </div>
  );
  if (isShared) {
    const her = share(s.paid.her, s.expenses);
    return (
      <section className={ov.tiles} aria-label="Підсумки місяця">
        <Tile label="Спільні витрати" value={formatMoney(s.expenses)} />
        <Tile label={`${PERSON_MARK.her} платила`} value={formatMoney(s.paid.her)} />
        <Tile label={`${PERSON_MARK.his} платив`} value={formatMoney(s.paid.his)} />
        {s.expenses > 0 && (
          <div className={ov.meter}>
            <div className={ov.meterBar} aria-hidden="true">
              <span style={{ width: `${her}%`, background: SERIES.her }} />
              <span style={{ width: `${100 - her}%`, background: SERIES.his }} />
            </div>
            <span className={ov.meterText}>
              {PERSON_MARK.her} {her}% · {PERSON_MARK.his} {100 - her}%
            </span>
          </div>
        )}
        {ahead}
      </section>
    );
  }
  const used = share(s.expenses, s.income);
  return (
    <section className={ov.tiles} aria-label="Підсумки місяця">
      <Tile label="Доходи" value={formatMoney(s.income)} tone="plus" />
      <Tile label="Витрачено" value={formatMoney(s.expenses)} />
      <Tile label="Залишок" value={signed(s.balance)} tone={s.balance < 0 ? 'minus' : undefined} />
      {s.deductions.length > 0 && (
        <div className={ov.tilesNote}>
          <IncomeBreakdown gross={s.gross} deductions={s.deductions} nameOf={nameOf} />
        </div>
      )}
      {s.income > 0 && (
        <div className={ov.meter}>
          <div className={ov.meterBar} data-over={used > 100} aria-hidden="true">
            <span style={{ width: `${Math.min(100, used)}%` }} />
          </div>
          <span className={ov.meterText}>
            {used > 100 ? `витрачено на ${used - 100}% більше за дохід` : `витрачено ${used}% доходу`}
          </span>
        </div>
      )}
      {ahead}
    </section>
  );
}

function Tile({ label, value, tone }: { label: string; value: string; tone?: 'plus' | 'minus' }) {
  return (
    <div className={ov.tile}>
      <span className={ov.tileLabel}>{label}</span>
      <span className={ov.tileValue} data-tone={tone}>
        {value}
      </span>
    </div>
  );
}

/** Each Category this month beside its usual month, as two bars on one scale. */
function Usual({
  rows,
  months,
  nameOf,
}: {
  rows: MonthCategory[];
  months: number;
  nameOf: (c: MonthCategory) => string;
}) {
  const [all, setAll] = useState(false);
  const shown = all ? rows : rows.slice(0, USUAL_ROWS);
  const max = Math.max(1, ...rows.map((c) => Math.max(c.amount, c.usual ?? 0)));
  return (
    <section className={ov.section} aria-label="Порівняно зі звичним">
      <h3 className={ov.heading}>Порівняно зі звичним</h3>
      <p className={ov.hint}>
        Звичне — середнє за {months === 1 ? 'попередній місяць' : `${months} попередні місяці`}.
      </p>
      <ul className={ov.usual}>
        {shown.map((c) => {
          const change = c.usual ? percentChange(c.usual, c.amount) : null;
          return (
            <li key={c.key} className={ov.usualRow}>
              <span className={ov.usualHead}>
                <span className={ov.shareName}>{nameOf(c)}</span>
                <span className={ov.rowValue}>{formatMoney(c.amount)}</span>
                <span
                  className={ov.usualChange}
                  data-tone={change === null ? undefined : change >= 10 ? 'minus' : change <= -10 ? 'plus' : undefined}
                >
                  {change === null
                    ? 'нове'
                    : Math.abs(change) < 5
                      ? 'як звичайно'
                      : `${change > 0 ? '↑' : '↓'} ${Math.abs(change)}%`}
                </span>
              </span>
              <span className={ov.usualBars} aria-hidden="true">
                <span className={ov.usualNow} style={{ width: `${(c.amount / max) * 100}%` }} />
                <span className={ov.usualThen} style={{ width: `${((c.usual ?? 0) / max) * 100}%` }} />
              </span>
              <span className={ov.usualMeta}>звичайно {formatMoney(c.usual ?? 0)}</span>
            </li>
          );
        })}
      </ul>
      {rows.length > USUAL_ROWS && (
        <button type="button" className={ov.more} onClick={() => setAll(!all)}>
          {all ? 'менше' : `усі ${rows.length}`}
        </button>
      )}
    </section>
  );
}
