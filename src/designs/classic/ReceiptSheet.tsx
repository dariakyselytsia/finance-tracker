import { useEffect, useId, useState } from 'react';
import type { Firestore } from 'firebase/firestore';
import { categoriesOf, type Category } from '../../data/categories';
import { dateLabel } from '../../data/dates';
import { formatMoney } from '../../data/money';
import {
  deleteReceipt,
  editSharedLines,
  loadReceipt,
  saveReceipt,
  type LoadedReceipt,
  type SharedLineEdit,
} from '../../data/receiptStore';
import { LINE_NAME_MAX, type Measure, type ReceiptDraft, type ReceiptLineDraft } from '../../data/receipts';
import type { Person } from '../../data/types';
import { useModal } from '../../hooks/useModal';
import app from './App.module.css';
import { PERSON_MARK } from './people';
import { Review } from './ScanSheet';
import { whoseLabel } from './TransactionSheet';
import styles from './Sheet.module.css';
import own from './CategorySheet.module.css';
import { Backdrop } from './Backdrop';
import { MeasureInputs, measureSummary } from './MeasureField';
import measureStyles from './MeasureField.module.css';

interface Props {
  db: Firestore;
  who: Person;
  receiptId: string;
  categories: Category[];
  onSaved: (date: string) => void;
  onClose: () => void;
  onError: (message: string) => void;
}

type Load = { status: 'loading' } | { status: 'ready'; receipt: LoadedReceipt } | { status: 'error'; message: string };

/** A saved Receipt: its owner edits it, the other person sees its shared part. */
export function ReceiptSheet({ db, who, receiptId, categories, onSaved, onClose, onError }: Props) {
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  useModal(onClose);

  useEffect(() => {
    let live = true;
    loadReceipt(db, who, receiptId).then(
      (receipt) => live && setLoad({ status: 'ready', receipt }),
      (err: unknown) => live && setLoad({ status: 'error', message: err instanceof Error ? err.message : String(err) }),
    );
    return () => {
      live = false;
    };
  }, [db, who, receiptId]);

  const fail = (what: string) => (err: unknown) =>
    onError(`${what}: ${err instanceof Error ? err.message : String(err)}`);

  function save(receipt: LoadedReceipt, draft: ReceiptDraft) {
    saveReceipt(db, who, draft, receipt.saved).catch(fail('Не вдалося зберегти Чек'));
    onSaved(draft.date);
  }

  function remove(receipt: LoadedReceipt) {
    deleteReceipt(db, receipt.saved).catch(fail('Не вдалося видалити Чек'));
    onClose();
  }

  const ledger = load.status === 'ready' && !load.receipt.isOwner ? 'shared' : who;

  return (
    <Backdrop onClose={onClose}>
      <div
        className={`${app.card} ${styles.sheet}`}
        data-ledger={ledger}
        role="dialog"
        aria-modal="true"
        aria-label="Чек"
        onClick={(e) => e.stopPropagation()}
      >
        <div className={styles.form}>
          <div className={styles.head}>
            <div>
              <h2 className={own.title}>Чек</h2>
              {load.status === 'ready' && !load.receipt.isOwner && (
                <p className={own.subtitle}>
                  {PERSON_MARK[load.receipt.owner]} {load.receipt.owner === 'her' ? 'сканувала' : 'сканував'} · видно
                  лише спільні позиції
                </p>
              )}
            </div>
            <button type="button" className={styles.close} aria-label="Закрити" onClick={onClose}>
              ×
            </button>
          </div>

          {load.status === 'loading' && <p className={app.muted}>завантаження…</p>}
          {load.status === 'error' && <p className={styles.problem}>{load.message}</p>}

          {load.status === 'ready' &&
            (load.receipt.isOwner ? (
              <Review
                who={who}
                categories={categories}
                initial={load.receipt.draft}
                onSave={(draft) => save(load.receipt, draft)}
                onDelete={() => remove(load.receipt)}
              />
            ) : (
              <SharedView
                receipt={load.receipt}
                categories={categories}
                onSave={(edit) => {
                  const { next, saved } = editSharedLines(db, load.receipt, [edit]);
                  saved.catch(fail('Не вдалося зберегти зміни'));
                  setLoad({ status: 'ready', receipt: next });
                }}
              />
            ))}
        </div>
      </div>
    </Backdrop>
  );
}

const sameMeasure = (a: Measure, b: Measure) =>
  a.qty === b.qty && a.qtyUnit === b.qtyUnit && a.packAmount === b.packAmount && a.packUnit === b.packUnit;

/**
 * The other person's view: the shared lines, whose names, quantities, Pack
 * sizes and Categories they may fix, one line at a time, and nothing else.
 */
function SharedView({
  receipt,
  categories,
  onSave,
}: {
  receipt: LoadedReceipt;
  categories: Category[];
  onSave: (edit: SharedLineEdit) => void;
}) {
  const { draft } = receipt;
  const shared = categoriesOf(categories, 'shared', 'expense');
  return (
    <>
      <div className={own.summary}>
        <span>
          {draft.store || 'Чек'} · {dateLabel(draft.date)}
        </span>
        <span>усього {formatMoney(draft.total)}</span>
      </div>
      <ul className={own.list}>
        {draft.lines.map((l) => (
          <SharedLine key={l.key} line={l} owner={receipt.owner} shared={shared} onSave={onSave} />
        ))}
      </ul>
      <p className={own.subtitle}>
        Назву, категорію, кількість і фасовку продукту можна виправити в «змінити»; решту Чека змінює той, хто його
        сканував.
      </p>
    </>
  );
}

/** One shared line: «змінити» opens its name, Category and measure; «готово» saves them. */
function SharedLine({
  line,
  owner,
  shared,
  onSave,
}: {
  line: ReceiptLineDraft;
  owner: Person;
  shared: Category[];
  onSave: (edit: SharedLineEdit) => void;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [measure, setMeasure] = useState<Measure>(line);
  const editorId = useId();
  const name0 = line.nameUk || line.rawName;
  const categoryName = shared.find((c) => c.id === line.categoryId)?.name ?? 'Без категорії';
  const whose = line.split !== 'none' ? whoseLabel(line.split, owner) : null;
  const clean = name.replace(/\s+/g, ' ').trim();

  function start() {
    setName(name0);
    setCategoryId(line.categoryId);
    setMeasure(line);
    setOpen(true);
  }

  function done() {
    if (!clean) return;
    const same = clean === name0 && categoryId === line.categoryId && sameMeasure(measure, line);
    if (!same && line.id) {
      const { qty, qtyUnit, packAmount, packUnit } = measure;
      onSave({
        id: line.id,
        nameUk: clean,
        measure: { qty, qtyUnit, packAmount, packUnit },
        categoryId,
        total: line.total,
      });
    }
    setOpen(false);
  }

  return (
    <li className={`${own.row} ${own.wrap}`}>
      <span className={own.main}>
        {open ? (
          <input
            className={`${styles.input} ${own.rename}`}
            value={name}
            maxLength={LINE_NAME_MAX}
            aria-label="Назва продукту"
            aria-invalid={!clean}
            onChange={(e) => setName(e.target.value)}
          />
        ) : (
          <span>{name0}</span>
        )}
        {line.deposit ? (
          <span className={own.note}>кауція</span>
        ) : open ? (
          <span className={own.picks}>
            <select
              className={`${styles.input} ${own.category}`}
              value={categoryId}
              aria-label="Категорія"
              onChange={(e) => setCategoryId(e.target.value)}
            >
              {!shared.some((c) => c.id === categoryId) && <option value={categoryId}>Без категорії</option>}
              {/* An archived Category can't be picked, but a line may keep the one it has. */}
              {shared
                .filter((c) => !c.archived || c.id === line.categoryId)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
            </select>
            {whose && <span className={own.note}>{whose}</span>}
          </span>
        ) : (
          <span className={own.note}>
            {categoryName}
            {whose && ` · ${whose}`}
          </span>
        )}
      </span>
      <span className={own.amount}>{formatMoney(line.total)}</span>
      {!line.deposit && (
        <div className={`${own.measure} ${measureStyles.measure}`}>
          {open ? (
            <MeasureInputs id={editorId} line={line} onChange={setMeasure} />
          ) : (
            <span className={measureStyles.text}>{measureSummary(line)}</span>
          )}
          <button
            type="button"
            className={measureStyles.toggle}
            aria-expanded={open}
            aria-controls={open ? editorId : undefined}
            disabled={open && !clean}
            onClick={open ? done : start}
          >
            {open ? 'готово' : 'змінити'}
          </button>
        </div>
      )}
    </li>
  );
}
