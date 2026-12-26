import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type { Firestore } from 'firebase/firestore';
import { today } from '../../data/dates';
import { everyLabel, hasRhythm, runningLow, snoozeUntil, type Snoozed } from '../../data/restock';
import {
  addItem,
  clearBought,
  ITEM_QTY_MAX,
  ITEM_TEXT_MAX,
  removeItem,
  subscribeShopping,
  updateItem,
  type ShoppingItem,
} from '../../data/shopping';
import type { Person } from '../../data/types';
import { plural } from '../../data/words';
import { usePricePoints } from '../../hooks/usePricePoints';
import app from './App.module.css';
import ledger from './Ledger.module.css';
import styles from './Shopping.module.css';

type Load = { status: 'loading' } | { status: 'ready'; items: ShoppingItem[] } | { status: 'error'; message: string };

/** The one Shopping list both people share. */
export function ShoppingScreen({ db, who }: { db: Firestore; who: Person }) {
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [error, setError] = useState<string | null>(null);

  useEffect(
    () =>
      subscribeShopping(
        db,
        (items) => setLoad({ status: 'ready', items }),
        (err) => setLoad({ status: 'error', message: err.message }),
      ),
    [db],
  );

  const write = (p: Promise<unknown>) =>
    p.catch((err: unknown) => setError(`Не вдалося зберегти: ${err instanceof Error ? err.message : String(err)}`));

  const items = load.status === 'ready' ? load.items : [];
  const left = items.filter((i) => !i.done);
  const bought = items.filter((i) => i.done);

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

      <section className={app.card} data-ledger="shared">
        <AddItem onAdd={(text, qty) => write(addItem(db, text, qty))} />

        {load.status === 'loading' && <p className={app.muted}>завантаження…</p>}
        {load.status === 'error' && <p className={app.cardText}>{load.message}</p>}
        {load.status === 'ready' && items.length === 0 && (
          <p className={`${app.cardText} ${styles.empty}`}>Список порожній. Що треба купити?</p>
        )}

        {left.length > 0 && (
          <ul className={styles.list}>
            {left.map((i) => (
              <Item key={i.id} item={i} db={db} write={write} />
            ))}
          </ul>
        )}

        {bought.length > 0 && (
          <>
            <div className={styles.boughtHead}>
              <span>Куплено ({bought.length})</span>
              <button
                type="button"
                className={styles.clear}
                onClick={() => confirm(`Прибрати ${bought.length} куплене зі списку?`) && write(clearBought(db, items))}
              >
                очистити куплене
              </button>
            </div>
            <ul className={styles.list}>
              {bought.map((i) => (
                <Item key={i.id} item={i} db={db} write={write} />
              ))}
            </ul>
          </>
        )}
      </section>

      {load.status === 'ready' && (
        <RunningLow db={db} who={who} items={items} onAdd={(name) => write(addItem(db, name, ''))} />
      )}
    </div>
  );
}

/** How many show before "ще …". */
const LOW_SHOWN = 5;
const SNOOZED = 'finance:stillhave';

function readSnoozed(): Snoozed {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(SNOOZED) ?? '{}');
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Snoozed) : {};
  } catch {
    return {};
  }
}

/** «Мабуть, закінчується»: products whose usual time between purchases has passed, to add with a tap. */
function RunningLow({
  db,
  who,
  items,
  onAdd,
}: {
  db: Firestore;
  who: Person;
  items: readonly ShoppingItem[];
  onAdd: (name: string) => void;
}) {
  const prices = usePricePoints(db, who);
  const [snoozed, setSnoozed] = useState(readSnoozed);
  const [all, setAll] = useState(false);
  const now = today();
  const points = prices.status === 'ready' ? prices.points : null;
  const low = useMemo(
    () =>
      points
        ? runningLow(
            points,
            now,
            items.map((i) => i.text),
            snoozed,
          )
        : [],
    [points, now, items, snoozed],
  );
  // Only a help: with no history to read, the list is all there is.
  if (!points) return null;
  const shown = all ? low : low.slice(0, LOW_SHOWN);

  const putOff = (p: (typeof low)[number]) => {
    // What has come due again needn't be remembered.
    const kept = Object.entries(snoozed).filter(([, until]) => until > now);
    const next = { ...Object.fromEntries(kept), [p.key]: snoozeUntil(p, now) };
    setSnoozed(next);
    try {
      localStorage.setItem(SNOOZED, JSON.stringify(next));
    } catch {
      // Storage blocked: put off until the page is opened again.
    }
  };

  return (
    <section className={app.card} data-ledger="shared">
      <h2 className={app.cardTitle}>Мабуть, закінчується</h2>
      {low.length === 0 ? (
        <p className={app.muted}>
          {hasRhythm(points, now)
            ? 'Наче всього вистачає.'
            : 'Коли продукт трапиться в Чеках у три різні дні, тут з’явиться підказка, що пора докупити.'}
        </p>
      ) : (
        <ul className={styles.list}>
          {shown.map((p) => (
            <li key={p.key} className={styles.item}>
              <span className={styles.low}>
                {p.name}
                <small>
                  <span>{everyLabel(p.every)}</span>
                  <span>востаннє {plural(p.since, 'день', 'дні', 'днів')} тому</span>
                </small>
              </span>
              <button type="button" className={styles.clear} aria-label={`Ще є: ${p.name}`} onClick={() => putOff(p)}>
                ще є
              </button>
              <button
                type="button"
                className={styles.addBtn}
                aria-label={`Додати в список: ${p.name}`}
                onClick={() => onAdd(p.name)}
              >
                +
              </button>
            </li>
          ))}
        </ul>
      )}
      {low.length > LOW_SHOWN && (
        <button type="button" className={styles.clear} onClick={() => setAll(!all)}>
          {all ? 'менше' : `ще ${low.length - LOW_SHOWN}`}
        </button>
      )}
    </section>
  );
}

function AddItem({ onAdd }: { onAdd: (text: string, qty: string) => void }) {
  const [text, setText] = useState('');
  const [qty, setQty] = useState('');
  const input = useRef<HTMLInputElement>(null);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    onAdd(text, qty);
    setText('');
    setQty('');
    // Keep the keyboard up for the next item.
    input.current?.focus();
  }

  return (
    <form className={styles.add} onSubmit={submit}>
      <input
        ref={input}
        className={styles.input}
        value={text}
        maxLength={ITEM_TEXT_MAX}
        placeholder="Що купити"
        aria-label="Що купити"
        enterKeyHint="done"
        onChange={(e) => setText(e.target.value)}
      />
      <input
        className={`${styles.input} ${styles.qty}`}
        value={qty}
        maxLength={ITEM_QTY_MAX}
        placeholder="к-сть"
        aria-label="Скільки"
        onChange={(e) => setQty(e.target.value)}
      />
      <button type="submit" className={styles.addBtn} aria-label="Додати" disabled={!text.trim()}>
        +
      </button>
    </form>
  );
}

function Item({ item, db, write }: { item: ShoppingItem; db: Firestore; write: (p: Promise<unknown>) => void }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(item.text);
  const [qty, setQty] = useState(item.qty);

  function save(e: FormEvent) {
    e.preventDefault();
    if (text.trim()) write(updateItem(db, item.id, { text, qty }));
    setEditing(false);
  }

  if (editing) {
    return (
      <li className={styles.item}>
        <form className={styles.add} onSubmit={save}>
          <input
            className={styles.input}
            value={text}
            maxLength={ITEM_TEXT_MAX}
            autoFocus
            aria-label="Назва"
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => e.key === 'Escape' && setEditing(false)}
          />
          <input
            className={`${styles.input} ${styles.qty}`}
            value={qty}
            maxLength={ITEM_QTY_MAX}
            aria-label="Скільки"
            onChange={(e) => setQty(e.target.value)}
          />
          <button type="submit" className={styles.addBtn} aria-label="Зберегти">
            ✓
          </button>
        </form>
      </li>
    );
  }

  return (
    <li className={styles.item} data-done={item.done}>
      <input
        type="checkbox"
        className={styles.check}
        checked={item.done}
        aria-label={item.done ? `Не куплено: ${item.text}` : `Куплено: ${item.text}`}
        onChange={() => write(updateItem(db, item.id, { done: !item.done }))}
      />
      <button
        type="button"
        className={styles.text}
        onClick={() => {
          setText(item.text);
          setQty(item.qty);
          setEditing(true);
        }}
      >
        {item.text}
        {item.qty && <span className={styles.itemQty}>{item.qty}</span>}
        {item.pending && <span className={styles.pending}> ⟳</span>}
      </button>
      <button
        type="button"
        className={styles.remove}
        aria-label={`Прибрати «${item.text}»`}
        onClick={() => write(removeItem(db, item.id))}
      >
        ×
      </button>
    </li>
  );
}
