import { useState } from 'react';
import type { Firestore } from 'firebase/firestore';
import { dateLabel } from '../../data/dates';
import { openTotal, setReturned, type Deposit } from '../../data/deposits';
import { formatMoney } from '../../data/money';
import type { LedgerId, Person } from '../../data/types';
import { useModal } from '../../hooks/useModal';
import app from './App.module.css';
import { PERSON_MARK } from './people';
import styles from './Sheet.module.css';
import own from './CategorySheet.module.css';
import { Backdrop } from './Backdrop';

interface Props {
  db: Firestore;
  who: Person;
  ledger: LedgerId;
  /** Deposits of this Ledger. */
  deposits: Deposit[];
  onClose: () => void;
  onError: (message: string) => void;
}

/** Deposits awaiting return: tick the ones whose packaging went back. */
export function DepositsSheet({ db, who, ledger, deposits, onClose, onError }: Props) {
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  useModal(onClose);

  const open = deposits.filter((d) => d.status === 'open');
  const returned = deposits.filter((d) => d.status === 'returned');
  const allSelected = open.length > 0 && open.every((d) => selected.has(d.id));

  const update = (ids: string[], value: boolean) =>
    setReturned(db, ids, who, value).catch((err: unknown) =>
      onError(`Не вдалося зберегти: ${err instanceof Error ? err.message : String(err)}`),
    );

  function toggle(id: string) {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelected(next);
  }

  const label = (d: Deposit) => `${d.shared ? `${PERSON_MARK[d.owner]} ` : ''}${d.store || 'Чек'}`;

  return (
    <Backdrop onClose={onClose}>
      <div
        className={`${app.card} ${styles.sheet}`}
        data-ledger={ledger}
        role="dialog"
        aria-modal="true"
        aria-label="Кауції"
        onClick={(e) => e.stopPropagation()}
      >
        <div className={styles.form}>
          <div className={styles.head}>
            <div>
              <h2 className={own.title}>Кауції</h2>
              <p className={own.subtitle}>чекає повернення: {formatMoney(openTotal(deposits))}</p>
            </div>
            <button type="button" className={styles.close} aria-label="Закрити" onClick={onClose}>
              ×
            </button>
          </div>

          {open.length === 0 ? (
            <p className={app.cardText}>Усе повернуто ✓</p>
          ) : (
            <>
              <div className={own.summary}>
                <span>{open.length} чекає повернення</span>
                <button
                  type="button"
                  className={own.linkBtn}
                  onClick={() => setSelected(allSelected ? new Set() : new Set(open.map((d) => d.id)))}
                >
                  {allSelected ? 'зняти всі' : 'вибрати всі'}
                </button>
              </div>
              <ul className={own.list}>
                {open.map((d) => (
                  <li key={d.id}>
                    <label className={own.row}>
                      <input
                        type="checkbox"
                        className={own.check}
                        checked={selected.has(d.id)}
                        onChange={() => toggle(d.id)}
                      />
                      <span className={own.main}>
                        <span>{label(d)}</span>
                        <span className={own.note}>{dateLabel(d.date)}</span>
                      </span>
                      <span className={own.amount}>{formatMoney(d.amount)}</span>
                    </label>
                  </li>
                ))}
              </ul>
              <div className={styles.actions}>
                <button
                  type="button"
                  className={`${app.buttonPrimary} ${styles.save}`}
                  disabled={selected.size === 0}
                  onClick={() => {
                    void update([...selected], true);
                    setSelected(new Set());
                  }}
                >
                  {selected.size ? `Повернуто (${selected.size})` : 'Вибери, що повернуто'}
                </button>
              </div>
            </>
          )}

          {returned.length > 0 && (
            <details>
              <summary className={own.subtitle}>Повернуто ({returned.length})</summary>
              <ul className={own.list}>
                {returned.map((d) => (
                  <li key={d.id} className={own.row}>
                    <span className={own.main}>
                      <span>{label(d)}</span>
                      <span className={own.note}>
                        {dateLabel(d.date)}
                        {d.returnedBy && ` · ${d.returnedBy === 'her' ? 'повернула' : 'повернув'} ${PERSON_MARK[d.returnedBy]}`}
                      </span>
                    </span>
                    <span className={own.amount}>{formatMoney(d.amount)}</span>
                    <button type="button" className={own.linkBtn} onClick={() => void update([d.id], false)}>
                      скасувати
                    </button>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      </div>
    </Backdrop>
  );
}
