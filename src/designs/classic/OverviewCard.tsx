import type { Firestore } from 'firebase/firestore';
import type { Category } from '../../data/categories';
import { monthLabel, type Month } from '../../data/dates';
import { formatMoney, formatMoneyWhole } from '../../data/money';
import { monthCategories } from '../../data/overview';
import type { LedgerId } from '../../data/types';
import { useOverview } from '../../hooks/useOverview';
import { byName, groupColor, namer, OWN_COLORS, shade } from './categoryNames';
import { MiniColumns, MiniRing, SERIES } from './charts';
import { PERSON_MARK } from './people';
import app from './App.module.css';
import ov from './Overview.module.css';

const share = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

/**
 * The Ledger's two cards under its totals: "Огляд" with the month's ring,
 * which opens the month, and "Статистика" with twelve months of columns,
 * which leads to the tab.
 */
export function OverviewCards({
  db,
  ledger,
  end,
  hideShared,
  categories,
  onOpen,
  onStats,
}: {
  db: Firestore;
  ledger: LedgerId;
  end: Month;
  hideShared: boolean;
  categories: Category[];
  onOpen: () => void;
  onStats: () => void;
}) {
  const state = useOverview(db, ledger, end, hideShared, categories);
  const isShared = ledger === 'shared';
  const status = state.status === 'error' ? 'не вдалося завантажити' : 'завантаження…';

  let month = null;
  let stats = null;
  if (state.status === 'ready') {
    const i = state.months.length - 1;
    const s = state.summaries[i];
    const rows = monthCategories(state.trends, i, byName(namer(categories))).filter((c) => c.amount > 0);
    const slices = rows
      .filter((c) => c.order < OWN_COLORS)
      .flatMap((c) => {
        const parts = c.parts.filter((p) => p.amount > 0);
        const color = groupColor(c.order);
        return parts.map((p) => ({
          key: p.key,
          value: p.amount,
          color: !isShared && parts.length > 1 && p.ledger === 'shared' ? shade(color) : color,
        }));
      });
    const rest = rows.filter((c) => c.order >= OWN_COLORS).reduce((a, c) => a + c.amount, 0);
    if (rest > 0) slices.push({ key: 'others', value: rest, color: SERIES.others });
    const her = share(s.paid.her, s.expenses);
    month = (
      <span className={ov.cardBody}>
        <MiniRing slices={slices} />
        <span className={ov.cardLines}>
          <strong>{formatMoney(s.expenses)}</strong>
          {isShared
            ? s.expenses > 0
              ? `${PERSON_MARK.her} ${her}% · ${PERSON_MARK.his} ${100 - her}%`
              : 'ще немає спільних витрат'
            : s.income > 0
              ? `витрачено ${share(s.expenses, s.income)}% доходу`
              : 'витрачено'}
        </span>
      </span>
    );

    const expenses = state.summaries.map((x) => x.expenses);
    const average = Math.round(expenses.reduce((a, b) => a + b, 0) / expenses.length);
    stats = (
      <>
        <span className={ov.cardMeta}>
          {expenses.length === 1 ? 'за місяць' : `${expenses.length} міс.`} · у середньому {formatMoneyWhole(average)}
          /міс.
        </span>
        <MiniColumns values={expenses} highlight={expenses.length - 1} height={44} />
      </>
    );
  }

  return (
    <>
      <button type="button" className={`${app.card} ${ov.card}`} data-ledger={ledger} onClick={onOpen}>
        <span className={ov.cardHead}>
          <span className={app.cardTitle}>Огляд</span>
          <span className={ov.cardMore} aria-hidden="true">
            {monthLabel(end).toLowerCase()} →
          </span>
        </span>
        {month ?? <span className={ov.cardMeta}>{status}</span>}
      </button>
      <button type="button" className={`${app.card} ${ov.card}`} data-ledger={ledger} onClick={onStats}>
        <span className={ov.cardHead}>
          <span className={app.cardTitle}>Статистика</span>
          <span className={ov.cardMore} aria-hidden="true">
            місяці й ціни →
          </span>
        </span>
        {stats ?? <span className={ov.cardMeta}>{status}</span>}
      </button>
    </>
  );
}
