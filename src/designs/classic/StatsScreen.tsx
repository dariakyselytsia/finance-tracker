import { useCallback, useMemo, useState } from 'react';
import type { FirebaseApp } from 'firebase/app';
import type { Firestore } from 'firebase/firestore';
import { categoryName, type Category } from '../../data/categories';
import { monthLabel, monthOf, monthShort, monthSpan, today, type Month } from '../../data/dates';
import { formatMoney, formatMoneyWhole } from '../../data/money';
import {
  groupTrends,
  nextWindowEnd,
  percentChange,
  previousWindowEnd,
  type MonthSummary,
  type TrendGroup,
} from '../../data/overview';
import type { LedgerId, Person } from '../../data/types';
import { useOverview } from '../../hooks/useOverview';
import { useStoredChoice } from '../../hooks/useStoredChoice';
import { byName, groupColor, namer, OWN_COLORS, shade } from './categoryNames';
import { Legend, MonthColumns, SERIES, type Series } from './charts';
import { PERSON_MARK } from './people';
import { PricesView } from './PricesView';
import { StoryEntry, StorySheet } from './StorySheet';
import { YearEntry } from './year/YearEntry';
import {
  CalendarCard,
  ContributionCard,
  DebtsTimelineCard,
  InflationCard,
  PaceCard,
  RecurringCard,
  TopProductsCard,
  WeekdaysCard,
  YearRingCard,
} from './StatsCards';
import { usePricePoints } from '../../hooks/usePricePoints';
import app from './App.module.css';
import { DisplayRateNote } from './DisplayRateNote';
import ledgerStyles from './Ledger.module.css';
import ov from './Overview.module.css';

type View = 'months' | 'prices';
const VIEWS: readonly View[] = ['months', 'prices'];
const VIEW_LABELS: Record<View, string> = { months: 'Місяці', prices: 'Ціни' };

const signed = (g: number) => `${g < 0 ? '−' : g > 0 ? '+' : ''}${formatMoney(Math.abs(g))}`;
/** Whole units, where every column has to fit a phone. */
const rounded = formatMoneyWhole;
const signedRounded = (g: number) => `${g < 0 ? '−' : g > 0 ? '+' : ''}${rounded(Math.abs(g))}`;

/** «Статистика»: a Ledger across months, and what products cost over time. */
export function StatsScreen({
  firebaseApp,
  db,
  who,
  categories,
}: {
  firebaseApp: FirebaseApp;
  db: Firestore;
  who: Person;
  categories: Category[];
}) {
  const [ledger, setLedger] = useStoredChoice<LedgerId>('finance:ledger', [who, 'shared'], who);
  const [view, setView] = useStoredChoice<View>('finance:stats', VIEWS, 'months');
  const [hideShared, setHideShared] = useState(false);
  const isShared = ledger === 'shared';

  const views = (
    <div className={app.nav} data-ledger={who} data-decor="tabs">
      <div className={app.tabs} role="tablist" aria-label="Статистика">
        {VIEWS.map((v) => (
          <button
            key={v}
            type="button"
            role="tab"
            aria-selected={view === v}
            className={app.tab}
            onClick={() => setView(v)}
          >
            {VIEW_LABELS[v]}
          </button>
        ))}
      </div>
    </div>
  );

  if (view === 'prices')
    return (
      <div className={`${ledgerStyles.screen} ${ov.stats}`} data-ledger={who}>
        {views}
        <DisplayRateNote />
        <Prices db={db} who={who} />
      </div>
    );

  return (
    <div className={`${ledgerStyles.screen} ${ov.stats}`} data-ledger={ledger}>
      {views}
      <div className={ledgerStyles.toolbar}>
        <div className={ledgerStyles.switch} role="group" aria-label="Журнал" data-decor="switch">
          {([who, 'shared'] as const).map((l) => (
            <button
              key={l}
              type="button"
              className={ledgerStyles.switchBtn}
              data-ledger={l}
              aria-pressed={ledger === l}
              onClick={() => setLedger(l)}
            >
              {l === 'shared' ? 'Спільний' : 'Мій'}
            </button>
          ))}
        </div>
        {!isShared && (
          <button
            type="button"
            className={ledgerStyles.filter}
            data-decor="chip"
            aria-pressed={hideShared}
            onClick={() => setHideShared(!hideShared)}
          >
            {hideShared ? '✓ ' : ''}без спільних
          </button>
        )}
      </div>
      <DisplayRateNote />

      <Months
        key={ledger}
        firebaseApp={firebaseApp}
        db={db}
        who={who}
        ledger={ledger}
        hideShared={!isShared && hideShared}
        categories={categories}
      />
    </div>
  );
}

/**
 * Prices, loaded only when opened: one product's history, personal inflation,
 * and the top products. The other person's private purchases only steer the
 * history; inflation and top products are what you and the shared Ledger spend.
 */
function Prices({ db, who }: { db: Firestore; who: Person }) {
  const prices = usePricePoints(db, who);
  const own = useMemo(() => (prices.status === 'ready' ? prices.points.filter((p) => !p.theirs) : []), [prices]);
  return (
    <>
      <section className={`${app.card} ${ov.pricesCard}`} data-ledger="shared">
        <h2 className={app.cardTitle}>Ціни</h2>
        <PricesView load={prices} />
      </section>
      {prices.status === 'ready' && (
        <>
          <InflationCard points={own} />
          <TopProductsCard points={own} />
        </>
      )}
    </>
  );
}

/** Twelve months of a Ledger: columns, what was left each month, and Categories by month. */
function Months({
  firebaseApp,
  db,
  who,
  ledger,
  hideShared,
  categories,
}: {
  firebaseApp: FirebaseApp;
  db: Firestore;
  who: Person;
  ledger: LedgerId;
  hideShared: boolean;
  categories: Category[];
}) {
  const current = monthOf(today());
  const [story, setStory] = useState<Month | null>(null);
  const [storyVersion, setStoryVersion] = useState(0);
  const closeStory = useCallback(() => {
    setStory(null);
    setStoryVersion((v) => v + 1);
  }, []);
  const [end, setEnd] = useState(current);
  // The picked month, counted from the window's end, so it stays put while data loads.
  const [fromEnd, setFromEnd] = useState(0);
  const state = useOverview(db, ledger, end, hideShared, categories);
  const isShared = ledger === 'shared';

  if (state.status === 'loading')
    return (
      <section className={app.card} data-ledger={ledger}>
        <p className={app.muted}>завантаження…</p>
      </section>
    );
  if (state.status === 'error')
    return (
      <section className={app.card} data-ledger={ledger}>
        <p className={app.cardText}>Не вдалося завантажити: {state.message}</p>
      </section>
    );

  const { months, summaries, trends, first, txs, debts } = state;
  const n = months.length;
  const selected = Math.max(0, n - 1 - fromEnd);
  const pick = (i: number) => setFromEnd(n - 1 - i);
  const s = summaries[selected];
  const prev = selected > 0 ? summaries[selected - 1] : null;
  const back = previousWindowEnd(months, first);
  const forward = nextWindowEnd(end, current);
  const move = (to: Month | null) => {
    if (!to) return;
    setEnd(to);
    setFromEnd(0);
  };

  const series: Series[] = isShared
    ? [
        {
          key: 'her',
          label: `${PERSON_MARK.her} платила`,
          color: SERIES.her,
          values: summaries.map((x) => x.paid.her),
        },
        { key: 'his', label: `${PERSON_MARK.his} платив`, color: SERIES.his, values: summaries.map((x) => x.paid.his) },
      ]
    : [
        { key: 'expenses', label: 'Витрати', color: 'var(--accent)', values: summaries.map((x) => x.expenses) },
        { key: 'income', label: 'Доходи', color: SERIES.income, values: summaries.map((x) => x.income) },
      ];
  const describe = (i: number) => {
    const x = summaries[i];
    return isShared
      ? `${monthLabel(x.month)}: спільні витрати ${formatMoney(x.expenses)}`
      : `${monthLabel(x.month)}: витрати ${formatMoney(x.expenses)}, доходи ${formatMoney(x.income)}`;
  };
  const name = namer(categories);
  const groups = groupTrends(trends, byName(name));
  const noData = summaries.every((x) => x.expenses === 0 && x.income === 0);

  // With the month's story beside it, the first card and the pace column end level.
  const level = !noData && months[selected] < current;

  return (
    <>
      <section className={app.card} data-ledger={ledger} data-level={level}>
        <h2 className={app.cardTitle}>{isShared ? 'Хто скільки платив' : 'Витрати й доходи'}</h2>
        <div className={ledgerStyles.monthBar}>
          <button
            type="button"
            className={ledgerStyles.arrow}
            aria-label="Попередні 12 місяців"
            disabled={!back}
            onClick={() => move(back)}
          >
            ←
          </button>
          <h3 className={ov.period}>{monthSpan(months[0], months[n - 1])}</h3>
          <button
            type="button"
            className={ledgerStyles.arrow}
            aria-label="Наступні 12 місяців"
            disabled={!forward}
            onClick={() => move(forward)}
          >
            →
          </button>
        </div>
        {noData ? (
          <p className={app.cardText}>За ці місяці ще немає Транзакцій.</p>
        ) : (
          <>
            <Legend series={series} />
            <MonthColumns
              months={months}
              series={series}
              stacked={isShared}
              selected={selected}
              onSelect={pick}
              describe={describe}
            />
            <Readout s={s} prev={prev} isShared={isShared} nameOf={(id) => categoryName(categories, ledger, id)} />
            {months[selected] < current && (
              <StoryEntry
                key={`${ledger}/${months[selected]}/${storyVersion}`}
                inline
                className={ov.narrowOnly}
                db={db}
                ledger={ledger}
                month={months[selected]}
                onOpen={() => setStory(months[selected])}
              />
            )}
          </>
        )}
      </section>

      {story && (
        <StorySheet
          firebaseApp={firebaseApp}
          db={db}
          who={who}
          ledger={ledger}
          month={story}
          categories={categories}
          onClose={closeStory}
        />
      )}

      {!noData && (
        <YearEntry
          key={`${ledger}/${months[selected].slice(0, 4)}`}
          className={ov.wide}
          db={db}
          who={who}
          ledger={ledger}
          year={Number(months[selected].slice(0, 4))}
          categories={categories}
        />
      )}

      {groups.length > 0 && !noData && (
        <section className={`${app.card} ${ov.wide}`} data-ledger={ledger}>
          <h2 className={app.cardTitle}>Категорії по місяцях</h2>
          <CategoryMonths
            months={months}
            groups={groups}
            name={(g) => name(g.parts[0])}
            isShared={isShared}
            selected={selected}
            onPick={pick}
          />
        </section>
      )}

      {!noData && (
        <>
          {/* On a wide screen the month's story sits under the pace, in the room beside the first card. */}
          <div className={ov.stack} data-level={level}>
            <PaceCard key={`pace${months[selected]}`} ledger={ledger} txs={txs} months={months} selected={selected} />
            {months[selected] < current && (
              <StoryEntry
                key={`${ledger}/${months[selected]}/${storyVersion}`}
                className={ov.wideOnly}
                db={db}
                ledger={ledger}
                month={months[selected]}
                onOpen={() => setStory(months[selected])}
              />
            )}
          </div>
          <CalendarCard key={`cal${months[selected]}`} ledger={ledger} txs={txs} month={months[selected]} />
          <section className={app.card} data-ledger={ledger}>
            <h2 className={app.cardTitle}>Місяць до місяця</h2>
            <MonthToMonth summaries={summaries} isShared={isShared} selected={selected} onPick={pick} />
          </section>
          <YearRingCard
            ledger={ledger}
            groups={groups}
            name={(g) => name(g.parts[0])}
            isShared={isShared}
            months={months}
          />
          <WeekdaysCard ledger={ledger} txs={txs} months={months} />
        </>
      )}

      {!noData && <RecurringCard ledger={ledger} txs={txs} months={months} categories={categories} />}
      {isShared && !noData && (
        <ContributionCard txs={txs} debts={debts} months={months} selected={selected} onPick={pick} />
      )}
      {isShared && <DebtsTimelineCard debts={debts} months={months} selected={selected} onPick={pick} />}
    </>
  );
}

/** The picked month in words, against the month before it. */
function Readout({
  s,
  prev,
  isShared,
  nameOf,
}: {
  s: MonthSummary;
  prev: MonthSummary | null;
  isShared: boolean;
  nameOf: (categoryId: string) => string;
}) {
  const change = prev ? percentChange(prev.expenses, s.expenses) : null;
  return (
    <div className={ov.readout} aria-live="polite">
      <div className={ov.readoutHead}>
        <span>{monthLabel(s.month)}</span>
        {change !== null && (
          <span className={ov.change}>
            витрати {change > 0 ? '↑' : change < 0 ? '↓' : '='} {Math.abs(change)}% від попереднього місяця
          </span>
        )}
      </div>
      {isShared ? (
        <>
          <Row label="Спільні витрати" value={formatMoney(s.expenses)} />
          <Row label={`${PERSON_MARK.her} платила`} value={formatMoney(s.paid.her)} color={SERIES.her} />
          <Row label={`${PERSON_MARK.his} платив`} value={formatMoney(s.paid.his)} color={SERIES.his} />
        </>
      ) : (
        <>
          <Row label="Витрати" value={formatMoney(s.expenses)} color="var(--accent)" />
          {s.debtsOut > 0 && <Row label="з них повернення боргів" value={formatMoney(s.debtsOut)} sub />}
          <Row label="Доходи" value={formatMoney(s.income)} color={SERIES.income} />
          {s.deductions.length > 0 && (
            <>
              <Row label="брудними" value={formatMoney(s.gross)} sub />
              {s.deductions.map((d) => (
                <Row
                  key={`${d.categoryId}|${d.tag}`}
                  label={`− ${d.tag || nameOf(d.categoryId).toLocaleLowerCase('uk')}`}
                  value={formatMoney(d.amount)}
                  sub
                />
              ))}
            </>
          )}
          {s.debtsIn > 0 && <Row label="з них повернені борги" value={formatMoney(s.debtsIn)} sub />}
          <Row label="Різниця" value={signed(s.balance)} tone={s.balance < 0 ? 'minus' : 'plus'} />
        </>
      )}
    </div>
  );
}

function Row({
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

/**
 * Month to month, newest first. A personal Ledger: what was left of the
 * income, as a bar either side of zero. The shared one: who paid what share.
 */
function MonthToMonth({
  summaries,
  isShared,
  selected,
  onPick,
}: {
  summaries: MonthSummary[];
  isShared: boolean;
  selected: number;
  onPick: (i: number) => void;
}) {
  const maxAbs = Math.max(1, ...summaries.map((x) => Math.abs(x.balance)));
  const rows = summaries.map((x, i) => ({ x, i })).reverse();
  return (
    <>
      <p className={ov.hint}>
        {isShared
          ? 'Частка кожного у спільних витратах.'
          : 'Доходи мінус витрати: праворуч лишилося, ліворуч перевитрата.'}
      </p>
      <ul className={ov.mtm}>
        {rows.map(({ x, i }) => {
          const her = x.expenses > 0 ? Math.round((x.paid.her / x.expenses) * 100) : 0;
          return (
            <li key={x.month}>
              <button
                type="button"
                className={ov.mtmRow}
                aria-pressed={i === selected}
                onClick={() => onPick(i)}
                aria-label={
                  isShared
                    ? `${monthLabel(x.month)}: ${formatMoney(x.expenses)}, ${PERSON_MARK.her} ${her}%, ${PERSON_MARK.his} ${100 - her}%`
                    : `${monthLabel(x.month)}: ${signed(x.balance)}`
                }
              >
                <span className={ov.mtmMonth}>{monthShort(x.month)}</span>
                {isShared ? (
                  <span className={ov.mtmSplit} aria-hidden="true">
                    {x.expenses > 0 && (
                      <>
                        <span style={{ width: `${her}%`, background: SERIES.her }} />
                        <span style={{ width: `${100 - her}%`, background: SERIES.his }} />
                      </>
                    )}
                  </span>
                ) : (
                  <span className={ov.mtmAxis} aria-hidden="true">
                    <span
                      className={ov.mtmBar}
                      data-tone={x.balance < 0 ? 'minus' : 'plus'}
                      style={{ width: `${(Math.abs(x.balance) / maxAbs) * 50}%` }}
                    />
                  </span>
                )}
                <span className={ov.mtmValue} data-tone={isShared ? undefined : x.balance < 0 ? 'minus' : 'plus'}>
                  {isShared ? rounded(x.expenses) : signedRounded(x.balance)}
                </span>
                {i === selected && (
                  <span className={ov.mtmMeta}>
                    {isShared
                      ? `${PERSON_MARK.her} ${rounded(x.paid.her)} · ${PERSON_MARK.his} ${rounded(x.paid.his)}`
                      : `доходи ${rounded(x.income)} · витрати ${rounded(x.expenses)}`}
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}

/** Categories shown before "усі". */
const CATEGORY_CHARTS = 6;

/**
 * Categories by month: every Category its own columns in its ring colour,
 * biggest first, each on its own scale with its average across. A column
 * is split only into the Category's personal and shared parts (the shared
 * one lighter). The picked month is the same for all.
 */
function CategoryMonths({
  months,
  groups,
  name,
  isShared,
  selected,
  onPick,
}: {
  months: Month[];
  groups: TrendGroup[];
  name: (g: TrendGroup) => string;
  isShared: boolean;
  selected: number;
  onPick: (i: number) => void;
}) {
  const [all, setAll] = useState(false);
  const shown = all ? groups : groups.slice(0, CATEGORY_CHARTS);
  return (
    <>
      <p className={ov.hint}>
        {monthLabel(months[selected])}: торкнись стовпчика, щоб вибрати інший місяць. Пунктир — середнє.
      </p>
      <ul className={ov.catCharts}>
        {shown.map((g) => {
          const i = groups.indexOf(g);
          const color = colorFor(i);
          // Personal and shared told apart only where both are there.
          const split = !isShared && g.parts.length > 1;
          const series: Series[] = split
            ? g.parts.map((p) => ({
                key: p.key,
                label: p.ledger === 'shared' ? 'спільне' : 'особисте',
                color: p.ledger === 'shared' ? shade(color) : color,
                values: p.perMonth,
              }))
            : [{ key: g.key, label: name(g), color, values: g.perMonth }];
          const average = Math.round(g.total / months.length);
          const now = g.perMonth[selected];
          const change = now > 0 ? percentChange(average, now) : null;
          return (
            <li key={g.key} className={ov.catChart}>
              <div className={ov.catHead}>
                <span className={ov.shareDot} style={{ background: color }} aria-hidden="true" />
                <span className={ov.shareName}>
                  {name(g)}
                  {!isShared && g.parts.every((p) => p.ledger === 'shared') && (
                    <span className={ledgerStyles.badge}>спільна</span>
                  )}
                </span>
                <span className={ov.rowValue}>{formatMoney(now)}</span>
                <span
                  className={ov.usualChange}
                  data-tone={change === null ? undefined : change >= 10 ? 'minus' : change <= -10 ? 'plus' : undefined}
                >
                  {change === null
                    ? '—'
                    : Math.abs(change) < 5
                      ? 'як завжди'
                      : `${change > 0 ? '↑' : '↓'} ${Math.abs(change)}%`}
                </span>
              </div>
              {split && (
                <span className={ov.catParts}>
                  {g.parts.map((p, j) => (
                    <span key={p.key}>
                      <span className={ov.partDot} style={{ background: series[j].color }} aria-hidden="true" />
                      {series[j].label} {formatMoney(p.perMonth[selected])}
                    </span>
                  ))}
                </span>
              )}
              <MonthColumns
                months={months}
                series={series}
                stacked
                selected={selected}
                onSelect={onPick}
                describe={(m) => `${name(g)}, ${monthLabel(months[m])}: ${formatMoney(g.perMonth[m])}`}
                average={average}
                plotHeight={76}
              />
            </li>
          );
        })}
      </ul>
      {groups.length > CATEGORY_CHARTS && (
        <button type="button" className={ov.more} onClick={() => setAll(!all)}>
          {all ? 'менше' : `усі ${groups.length}`}
        </button>
      )}
    </>
  );
}

/** A Category's colour: its ring colour, or the Ledger's accent for one beyond the six (grey in the ring). */
const colorFor = (order: number) => (order < OWN_COLORS ? groupColor(order) : 'var(--accent)');
