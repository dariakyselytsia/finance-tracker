import type { Firestore } from 'firebase/firestore';
import type { Category } from '../../data/categories';
import type { Month } from '../../data/dates';
import type { LedgerId } from '../../data/types';
import { useModal } from '../../hooks/useModal';
import { MonthOverview } from './MonthOverview';
import app from './App.module.css';
import styles from './Sheet.module.css';
import own from './CategorySheet.module.css';
import ov from './Overview.module.css';
import { Backdrop } from './Backdrop';

interface Props {
  db: Firestore;
  ledger: LedgerId;
  /** The month it opens on: the one the Ledger shows. */
  end: Month;
  hideShared: boolean;
  categories: Category[];
  onClose: () => void;
}

/** Огляд: one month of a Ledger. Across months is the «Статистика» tab. */
export function OverviewSheet({ db, ledger, end, hideShared, categories, onClose }: Props) {
  useModal(onClose);
  const isShared = ledger === 'shared';

  return (
    <Backdrop onClose={onClose}>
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

          <MonthOverview db={db} ledger={ledger} start={end} hideShared={hideShared} categories={categories} />
        </div>
      </div>
    </Backdrop>
  );
}
