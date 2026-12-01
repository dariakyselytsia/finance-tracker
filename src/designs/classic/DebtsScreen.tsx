import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { Firestore } from 'firebase/firestore';
import { dateLabel, isIsoDate, today } from '../../data/dates';
import {
  createDebt,
  debtBalance,
  debtTotals,
  deleteDebt,
  other,
  owed,
  planWriteOff,
  setRepaid,
  subscribeDebts,
  updateDebt,
  writeOffDebts,
  type Debt,
  type DebtDraft,
} from '../../data/debts';
import { amountInputValue, formatMoney, parseAmount } from '../../data/money';
import { NOTE_MAX } from '../../data/transactions';
import type { Person } from '../../data/types';
import { useModal } from '../../hooks/useModal';
import app from './App.module.css';
import { DisplayRateNote } from './DisplayRateNote';
import ledger from './Ledger.module.css';
import { PERSON_MARK } from './people';
import { FabIcon } from './ThemeChrome';
import sheet from './Sheet.module.css';
import styles from './Debts.module.css';
import { Backdrop } from './Backdrop';

const PEOPLE = ['his', 'her'] as const;

const verb = (debtor: Person) => (debtor === 'her' ? 'винна' : 'винен');

/** "✧ винен ♡" / "♡ винна ✧" */
const owes = (debtor: Person, creditor: Person) => `${PERSON_MARK[debtor]} ${verb(debtor)} ${PERSON_MARK[creditor]}`;

type Load = { status: 'loading' } | { status: 'ready'; debts: Debt[] } | { status: 'error'; message: string };

/** Debts between the two of us: the balance, open ones, and repaid ones. */
export function DebtsScreen({ db, who }: { db: Firestore; who: Person }) {
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [editing, setEditing] = useState<{ debt: Debt | null } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const close = useCallback(() => setEditing(null), []);

  useEffect(
    () =>
      subscribeDebts(
        db,
        (debts) => setLoad({ status: 'ready', debts }),
        (err) => setLoad({ status: 'error', message: err.message }),
      ),
    [db],
  );

  const write = (p: Promise<unknown>) =>
    p.catch((err: unknown) => setError(`Не вдалося зберегти: ${err instanceof Error ? err.message : String(err)}`));

  const debts = load.status === 'ready' ? load.debts : [];
  const open = debts.filter((d) => d.status === 'open');
  const closed = debts.filter((d) => d.status !== 'open');
  const balance = debtBalance(debts);
  const totals = debtTotals(debts);
  const writeOff = planWriteOff(debts);
  const afterWriteOff = PEOPLE.map((p) => ({ person: p, left: totals[p] - writeOff.amount }));
  const leftText = afterWriteOff
    .map(({ person, left }) =>
      left > 0
        ? `${owes(person, other(person))} ${formatMoney(left)}`
        : `${PERSON_MARK[person]} нічого не ${verb(person)}`,
    )
    .join(' · ');

  function confirmWriteOff() {
    const sum = formatMoney(writeOff.amount);
    const question = `Списати по ${sum} з обох боків? Залишиться: ${leftText}. Витрати не зміняться. Скасувати це не можна.`;
    if (!confirm(question)) return;
    write(writeOffDebts(db, writeOff.changes));
  }

  return (
    <div className={ledger.screen} data-ledger="shared">
      {error && (
        <div className={ledger.error} role="alert">
          <span>{error}</span>
          <button type="button" className={ledger.dismiss} aria-label="Закрити" onClick={() => setError(null)}>
            ×
          </button>
        </div>
      )}

      {load.status === 'error' ? (
        <section className={app.card} data-ledger="shared">
          <h2 className={app.cardTitle}>Не вдалося завантажити Борги</h2>
          <p className={app.cardText}>{load.message}</p>
        </section>
      ) : load.status === 'loading' ? (
        <p className={app.muted}>завантаження…</p>
      ) : (
        <>
          <section
            className={`${app.card} ${styles.balance}`}
            data-ledger="shared"
            data-decor="screen"
            aria-label="Баланс"
          >
            {balance ? (
              <>
                <span className={styles.balanceLabel}>{owes(balance.debtor, balance.creditor)}</span>
                <span className={styles.balanceValue}>{formatMoney(balance.amount)}</span>
                {totals.her > 0 && totals.his > 0 && (
                  <span className={styles.balanceParts}>
                    <span>
                      {PERSON_MARK.his} {verb('his')} {formatMoney(totals.his)}
                    </span>{' '}
                    −{' '}
                    <span>
                      {PERSON_MARK.her} {verb('her')} {formatMoney(totals.her)}
                    </span>
                  </span>
                )}
              </>
            ) : (
              <span className={styles.balanceLabel}>Ми квити ✓</span>
            )}
          </section>
          <DisplayRateNote />

          {writeOff.amount > 0 && (
            <section
              className={`${app.card} ${styles.writeOff}`}
              data-ledger="shared"
              aria-label="Списати взаємні борги"
            >
              <p className={app.cardText}>
                Ви обоє винні одне одному за поділені витрати. Можна списати по {formatMoney(writeOff.amount)} з кожного
                боку. Витрати не зміняться.
              </p>
              <p className={styles.writeOffLeft}>
                Залишиться:
                {afterWriteOff.map(({ person, left }) => (
                  <span key={person}>
                    {left > 0 ? (
                      <>
                        {owes(person, other(person))} <b>{formatMoney(left)}</b>
                      </>
                    ) : (
                      `${PERSON_MARK[person]} нічого не ${verb(person)}`
                    )}
                  </span>
                ))}
              </p>
              <button type="button" className={app.buttonPrimary} onClick={confirmWriteOff}>
                Списати взаємні борги
              </button>
            </section>
          )}

          {open.length === 0 ? (
            <section className={app.card} data-ledger="shared">
              <p className={app.cardText}>Відкритих Боргів немає. Натисни «+», щоб записати.</p>
            </section>
          ) : (
            <section className={app.card} data-ledger="shared">
              <h2 className={app.cardTitle}>Відкриті</h2>
              <ul className={styles.list}>
                {open.map((d) => (
                  <DebtRow
                    key={d.id}
                    debt={d}
                    who={who}
                    onOpen={() => setEditing({ debt: d })}
                    onRepaid={(v) => write(setRepaid(db, d.id, v))}
                  />
                ))}
              </ul>
            </section>
          )}

          {closed.length > 0 && (
            <details className={`${app.card} ${styles.repaid}`} data-ledger="shared">
              <summary className={app.cardTitle}>Повернуті й списані ({closed.length})</summary>
              <ul className={styles.list}>
                {closed.map((d) => (
                  <DebtRow
                    key={d.id}
                    debt={d}
                    who={who}
                    onOpen={() => setEditing({ debt: d })}
                    onRepaid={(v) => write(setRepaid(db, d.id, v))}
                  />
                ))}
              </ul>
            </details>
          )}
        </>
      )}

      <div className={ledger.fabs}>
        <button
          type="button"
          className={ledger.fab}
          data-decor="fab"
          data-fab="add"
          aria-label="Записати Борг"
          onClick={() => setEditing({ debt: null })}
        >
          <FabIcon kind="add" />
        </button>
      </div>

      {editing && (
        <DebtSheet
          who={who}
          debt={editing.debt}
          onSave={(draft) => {
            write(editing.debt ? updateDebt(db, editing.debt.id, draft) : createDebt(db, who, draft));
            setEditing(null);
          }}
          onDelete={() => {
            if (editing.debt) write(deleteDebt(db, editing.debt.id));
            setEditing(null);
          }}
          onClose={close}
        />
      )}
    </div>
  );
}

function DebtRow({
  debt: d,
  who,
  onOpen,
  onRepaid,
}: {
  debt: Debt;
  who: Person;
  onOpen: () => void;
  onRepaid: (repaid: boolean) => void;
}) {
  const isCreditor = d.creditor === who;
  return (
    <li className={styles.row} data-status={d.status}>
      <button type="button" className={styles.main} onClick={onOpen}>
        <span className={styles.who}>{owes(d.debtor, d.creditor)}</span>
        <span className={styles.note}>
          {d.note ? `${d.note} · ` : ''}
          {dateLabel(d.date)}
          {d.pending ? ' · ⟳' : ''}
        </span>
        {d.status === 'written-off' ? (
          <span className={styles.badge}>списано</span>
        ) : (
          d.writtenOff > 0 && (
            <span className={styles.note}>
              списано {formatMoney(d.writtenOff)} з {formatMoney(d.amount)}
            </span>
          )
        )}
      </button>
      {/* Amount and button stacked, so the note keeps most of a phone's width. */}
      <span className={styles.side}>
        <span className={styles.amount}>{formatMoney(d.status === 'written-off' ? d.amount : owed(d))}</span>
        {isCreditor && d.status !== 'written-off' && (
          <button type="button" className={styles.repaidBtn} onClick={() => onRepaid(d.status === 'open')}>
            {d.status === 'open' ? 'повернуто' : 'скасувати'}
          </button>
        )}
      </span>
    </li>
  );
}

interface SheetProps {
  who: Person;
  debt: Debt | null;
  onSave: (draft: DebtDraft) => void;
  onDelete: () => void;
  onClose: () => void;
}

function DebtSheet({ who, debt, onSave, onDelete, onClose }: SheetProps) {
  const mine = !debt || debt.createdBy === who;
  // Only whoever recorded an open Debt may change it; a Debt from a Split
  // changes only through its Expense or Receipt.
  const linked = debt?.linked ?? false;
  const editable = mine && !linked && (!debt || debt.status === 'open');
  const [debtor, setDebtor] = useState<Person>(debt?.debtor ?? other(who));
  const [amount, setAmount] = useState(debt ? amountInputValue(debt.amount) : '');
  const [date, setDate] = useState(debt?.date ?? today());
  const [note, setNote] = useState(debt?.note ?? '');
  const [tried, setTried] = useState(false);
  useModal(onClose);

  const parsed = parseAmount(amount);
  const valid = parsed !== null && isIsoDate(date);

  function submit(e: FormEvent) {
    e.preventDefault();
    setTried(true);
    if (!valid || parsed === null || !editable) return;
    onSave({ debtor, amount: parsed, date, note });
  }

  return (
    <Backdrop onClose={onClose}>
      <div
        className={`${app.card} ${sheet.sheet}`}
        data-ledger="shared"
        role="dialog"
        aria-modal="true"
        aria-label={debt ? 'Борг' : 'Новий Борг'}
        onClick={(e) => e.stopPropagation()}
      >
        <form className={sheet.form} onSubmit={submit} noValidate>
          <div className={sheet.head}>
            <div className={sheet.segmented} role="radiogroup" aria-label="Хто кому винен">
              {(['his', 'her'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  role="radio"
                  aria-checked={debtor === p}
                  className={sheet.segment}
                  disabled={!editable}
                  onClick={() => setDebtor(p)}
                >
                  {owes(p, other(p))}
                </button>
              ))}
            </div>
            <button type="button" className={sheet.close} aria-label="Закрити" onClick={onClose}>
              ×
            </button>
          </div>

          {!editable && (
            <p className={sheet.locked}>
              {debt && (debt.status !== 'open' || debt.writtenOff > 0)
                ? debt.status === 'repaid'
                  ? 'Повернутий Борг не змінюють.'
                  : 'Борг, з якого щось списано, більше не змінюється.'
                : linked
                  ? 'Цей Борг іде від поділеної витрати: щоб його змінити, зміни саму витрату чи Чек.'
                  : mine
                    ? 'Повернутий Борг не змінюють.'
                    : 'Змінити Борг може лише той, хто його записав.'}
            </p>
          )}

          <label className={sheet.amountField}>
            <span className={sheet.label}>Сума</span>
            <span className={sheet.amountRow}>
              <input
                className={sheet.amount}
                data-decor="amount"
                value={amount}
                inputMode="decimal"
                autoComplete="off"
                placeholder="0"
                autoFocus={!debt}
                readOnly={!editable}
                aria-invalid={tried && parsed === null}
                onChange={(e) => setAmount(e.target.value)}
              />
              <span className={sheet.currency}>zł</span>
            </span>
            {tried && parsed === null && <span className={sheet.problem}>Вкажи суму, наприклад 12,50</span>}
          </label>

          <div className={sheet.row}>
            <label className={sheet.field}>
              <span className={sheet.label}>Дата</span>
              <input
                type="date"
                className={sheet.input}
                value={date}
                readOnly={!editable}
                onChange={(e) => setDate(e.target.value)}
              />
            </label>
            <label className={`${sheet.field} ${sheet.grow}`}>
              <span className={sheet.label}>За що</span>
              <input
                className={sheet.input}
                value={note}
                maxLength={NOTE_MAX}
                placeholder="наприклад, кіно"
                readOnly={!editable}
                onChange={(e) => setNote(e.target.value)}
              />
            </label>
          </div>

          <div className={sheet.actions}>
            {debt && mine && !linked && (
              <button
                type="button"
                className={`${app.button} ${sheet.delete}`}
                onClick={() => confirm('Видалити цей Борг?') && onDelete()}
              >
                Видалити
              </button>
            )}
            {editable && (
              <button type="submit" className={`${app.buttonPrimary} ${sheet.save}`}>
                {debt ? 'Зберегти' : 'Записати'}
              </button>
            )}
          </div>
        </form>
      </div>
    </Backdrop>
  );
}
