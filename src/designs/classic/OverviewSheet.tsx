import { useState } from 'react';
import type { Firestore } from 'firebase/firestore';
import type { Category } from '../../data/categories';
import { monthLabel, monthOf, monthShort, monthShortYear, monthSpan, today, type Month } from '../../data/dates';
import { formatMoney } from '../../data/money';
import { nextWindowEnd, percentChange, previousWindowEnd, type MonthSummary } from '../../data/overview';
import type { LedgerId, Person } from '../../data/types';
import { useModal } from '../../hooks/useModal';
import { useOverview } from '../../hooks/useOverview';
import { Legend, MiniColumns, MonthColumns, SERIES, type Series } from './charts';
import { PERSON_MARK } from './people';
import { PricesView } from './PricesView';
import app from './App.module.css';
import ledgerStyles from './Ledger.module.css';
import styles from './Sheet.module.css';
import own from './CategorySheet.module.css';
import ov from './Overview.module.css';

interface Props {
  db: Firestore;
  who: Person;
  ledger: LedgerId;
  /** The window's last month when it opens. */
  end: Month;
  hideShared: boolean;
  categories: Category[];
  onClose: () => void;
}

type Tab = 'spending' | 'prices';

const signed = (g: number) => `${g < 0 ? '−' : g > 0 ? '+' : ''}${formatMoney(Math.abs(g))}`;
/** Whole złoty, for tables where every column has to fit a phone. */
const rounded = (g: number) => formatMoney(Math.round(g / 100) * 100);

/** Twelve months of a Ledger, and what products cost over time. */
export function OverviewSheet({ db, who, ledger, end: startEnd, hideShared, categories, onClose }: Props) {
  const [tab, setTab] = useState<Tab>('spending');
  useModal(onClose);
  const isShared = ledger === 'shared';

  return (
    <div className={styles.backdrop} onClick={onClose}>
      <div
        className={`${app.card} ${styles.sheet} ${ov.sheet}`}
        data-ledger={ledger}
        role="dialog"
        aria-modal="true"
        aria-label="Огляд"
        onClick={(e) => e.stopPropagation()}
      >
        <div className={styles.form}>
          <div className={styles.head}>
            <div>
              <h2 className={own.title}>Огляд</h2>
              <p className={own.subtitle}>
                {isShared ? 'Спільний Журнал' : 'Мій Журнал'}
                {hideShared && !isShared && ' · без спільних'}
              </p>
            </div>
            <button type="button" className={styles.close} aria-label="Закрити" onClick={onClose}>
              ×
            </button>
          </div>

          <div className={styles.segmented} role="radiogroup" aria-label="Розділ">
            {(
              [
                ['spending', 'Витрати'],
                ['prices', 'Ціни'],
              ] as const
            ).map(([t, label]) => (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={tab === t}
                className={`${styles.segment} ${ov.tab}`}
                onClick={() => setTab(t)}
              >
                {label}
              </button>
            ))}
          </div>

          {tab === 'spending' ? (
            <Spending db={db} ledger={ledger} startEnd={startEnd} hideShared={hideShared} categories={categories} />
          ) : (
            <PricesView db={db} who={who} />
          )}
        </div>
      </div>
    </div>
  );
}

function Spending({
  db,
  ledger,
  startEnd,
  hideShared,
  categories,
}: {
  db: Firestore;
  ledger: LedgerId;
  startEnd: Month;
  hideShared: boolean;
  categories: Category[];
}) {
  const [end, setEnd] = useState(startEnd);
  // The picked month, counted from the window's end, so it stays put while data loads.
  const [fromEnd, setFromEnd] = useState(0);
  const state = useOverview(db, ledger, end, hideShared);
  const isShared = ledger === 'shared';
  const current = monthOf(today());

  if (state.status === 'loading') return <p className={app.muted}>завантаження…</p>;
  if (state.status === 'error') return <p className={styles.problem}>Не вдалося завантажити: {state.message}</p>;

  const { months, summaries, trends, first } = state;
  const n = months.length;
  const selected = Math.max(0, n - 1 - fromEnd);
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

  const nameOf = (l: LedgerId, id: string) =>
    categories.find((c) => c.ledger === l && c.id === id)?.name ?? 'Без категорії';
  const noData = summaries.every((x) => x.expenses === 0 && x.income === 0);

  return (
    <>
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
          <section className={ov.section} aria-label={isShared ? 'Хто скільки платив' : 'Витрати й доходи'}>
            <h3 className={ov.heading}>{isShared ? 'Хто скільки платив' : 'Витрати й доходи'}</h3>
            <Legend series={series} />
            <MonthColumns
              months={months}
              series={series}
              stacked={isShared}
              selected={selected}
              onSelect={(i) => setFromEnd(n - 1 - i)}
              describe={describe}
            />
            <Readout s={s} prev={prev} isShared={isShared} />
          </section>

          <section className={ov.section} aria-label="Місяць до місяця">
            <h3 className={ov.heading}>Місяць до місяця</h3>
            <table className={ov.table}>
              <thead>
                <tr>
                  <th scope="col">Місяць</th>
                  {isShared ? (
                    <>
                      <th scope="col">Усього</th>
                      <th scope="col">{PERSON_MARK.her}</th>
                      <th scope="col">{PERSON_MARK.his}</th>
                    </>
                  ) : (
                    <>
                      <th scope="col">Витрати</th>
                      <th scope="col">Доходи</th>
                      <th scope="col">Різниця</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody>
                {summaries
                  .map((x, i) => ({ x, i }))
                  .reverse()
                  .map(({ x, i }) => (
                    <tr key={x.month} data-selected={i === selected} onClick={() => setFromEnd(n - 1 - i)}>
                      <th scope="row">{monthShortYear(x.month)}</th>
                      {isShared ? (
                        <>
                          <td>{rounded(x.expenses)}</td>
                          <td>{rounded(x.paid.her)}</td>
                          <td>{rounded(x.paid.his)}</td>
                        </>
                      ) : (
                        <>
                          <td>{rounded(x.expenses)}</td>
                          <td>{rounded(x.income)}</td>
                          <td data-tone={x.balance < 0 ? 'minus' : x.balance > 0 ? 'plus' : undefined}>
                            {x.balance < 0 ? '−' : x.balance > 0 ? '+' : ''}
                            {rounded(Math.abs(x.balance))}
                          </td>
                        </>
                      )}
                    </tr>
                  ))}
              </tbody>
            </table>
          </section>

          {trends.length > 0 && (
            <section className={ov.section} aria-label="Категорії по місяцях">
              <h3 className={ov.heading}>Категорії по місяцях</h3>
              <p className={ov.hint}>Темніший стовпчик: {monthLabel(s.month)}.</p>
              <ul className={ov.trends}>
                {trends.map((t) => (
                  <li key={t.key} className={ov.trend}>
                    <span className={ov.trendMain}>
                      <span className={ov.trendName}>
                        {t.ledger && t.categoryId ? nameOf(t.ledger, t.categoryId) : 'Повернення боргів'}
                        {!isShared && t.ledger === 'shared' && <span className={ledgerStyles.badge}>спільна</span>}
                      </span>
                      <span className={ov.trendMeta}>
                        {monthShort(s.month)}: {rounded(t.perMonth[selected])}
                      </span>
                      <span className={ov.trendMeta}>усього {rounded(t.total)}</span>
                    </span>
                    <MiniColumns values={t.perMonth} highlight={selected} height={28} />
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </>
  );
}

/** The picked month in words, against the month before it. */
function Readout({ s, prev, isShared }: { s: MonthSummary; prev: MonthSummary | null; isShared: boolean }) {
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
