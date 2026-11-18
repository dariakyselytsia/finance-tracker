import type { Firestore } from 'firebase/firestore';
import type { Category } from '../../data/categories';
import type { Person } from '../../data/types';
import { useModal } from '../../hooks/useModal';
import { CategoriesScreen } from './CategoriesScreen';
import app from './App.module.css';
import sheet from './Sheet.module.css';
import own from './CategorySheet.module.css';
import styles from './Categories.module.css';

/** Categories, from the account menu: your own Ledger's and the shared one's. */
export function CategoriesSheet({
  db,
  who,
  categories,
  onClose,
}: {
  db: Firestore;
  who: Person;
  categories: Category[];
  onClose: () => void;
}) {
  useModal(onClose);
  return (
    <div className={sheet.backdrop} onClick={onClose}>
      <div
        className={`${app.card} ${sheet.sheet} ${styles.sheet}`}
        data-ledger={who}
        role="dialog"
        aria-modal="true"
        aria-label="Категорії"
        onClick={(e) => e.stopPropagation()}
      >
        <div className={sheet.form}>
          <div className={sheet.head}>
            <div>
              <h2 className={own.title}>Категорії</h2>
              <p className={own.subtitle}>твій Журнал і спільний</p>
            </div>
            <button type="button" className={sheet.close} aria-label="Закрити" onClick={onClose}>
              ×
            </button>
          </div>
          <CategoriesScreen db={db} who={who} categories={categories} />
        </div>
      </div>
    </div>
  );
}
