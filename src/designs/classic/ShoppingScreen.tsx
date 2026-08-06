import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { Firestore } from 'firebase/firestore';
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
import app from './App.module.css';
import ledger from './Ledger.module.css';
import styles from './Shopping.module.css';

type Load = { status: 'loading' } | { status: 'ready'; items: ShoppingItem[] } | { status: 'error'; message: string };

/** The one Shopping list both people share. */
export function ShoppingScreen({ db }: { db: Firestore }) {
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
    </div>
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
        placeholder="скільки"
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
