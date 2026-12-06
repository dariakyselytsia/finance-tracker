import type { Firestore } from 'firebase/firestore';
import type { Month } from '../../data/dates';
import { formatMoney } from '../../data/money';
import type { LedgerId } from '../../data/types';
import { useOverview } from '../../hooks/useOverview';
import { MiniColumns } from './charts';
import app from './App.module.css';
import ov from './Overview.module.css';

/** The Ledger's last twelve months at a glance; opens the Overview. */
export function OverviewCard({
  db,
  ledger,
  end,
  hideShared,
  onOpen,
}: {
  db: Firestore;
  ledger: LedgerId;
  end: Month;
  hideShared: boolean;
  onOpen: () => void;
}) {
  const state = useOverview(db, ledger, end, hideShared);
  const expenses = state.status === 'ready' ? state.summaries.map((s) => s.expenses) : [];
  const average = expenses.length ? Math.round(expenses.reduce((a, b) => a + b, 0) / expenses.length) : 0;

  return (
    <button type="button" className={`${app.card} ${ov.card}`} data-ledger={ledger} onClick={onOpen}>
      <span className={ov.cardHead}>
        <span className={app.cardTitle}>Огляд</span>
        <span className={ov.cardMore} aria-hidden="true">
          графіки й ціни →
        </span>
      </span>
      <span className={ov.cardMeta}>
        {state.status === 'ready'
          ? `витрати за ${expenses.length === 1 ? 'місяць' : `${expenses.length} міс.`} · у середньому ${formatMoney(
              Math.round(average / 100) * 100,
            )}/міс.`
          : state.status === 'error'
            ? 'не вдалося завантажити'
            : 'завантаження…'}
      </span>
      {state.status === 'ready' && <MiniColumns values={expenses} highlight={expenses.length - 1} height={44} />}
    </button>
  );
}
