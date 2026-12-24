import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import type { Firestore } from 'firebase/firestore';
import { categoryName, type Category } from '../../data/categories';
import { monthLabel, monthOf, monthShort } from '../../data/dates';
import { formatMoney } from '../../data/money';
import { search, summarize, type SearchHit, type SearchLine } from '../../data/search';
import { subscribeSearchLines } from '../../data/searchStore';
import { subscribeVisible } from '../../data/transactionStore';
import type { Transaction } from '../../data/transactions';
import type { Person } from '../../data/types';
import { useModal } from '../../hooks/useModal';
import { PERSON_MARK } from './people';
import app from './App.module.css';
import styles from './Sheet.module.css';
import ledgerStyles from './Ledger.module.css';
import own from './SearchSheet.module.css';
import { Backdrop } from './Backdrop';

interface Props {
  db: Firestore;
  who: Person;
  categories: Category[];
  /** Opens what was found, over the search, which stays underneath. */
  onOpen: (hit: SearchHit) => void;
  onClose: () => void;
}

type Load<T> = T | null;

/** "1 витрата", "3 витрати", "12 витрат". */
function plural(n: number, one: string, few: string, many: string): string {
  const last = n % 10;
  const teen = n % 100 >= 11 && n % 100 <= 14;
  return `${n} ${!teen && last === 1 ? one : !teen && last >= 2 && last <= 4 ? few : many}`;
}

/** A word long enough to search by, or any number. */
const searchable = (q: string) => q.trim().length >= 2 || /\d/.test(q);

/** Пошук: every Transaction and product `who` can see, by note, Store, product, Category or amount. */
export function SearchSheet({ db, who, categories, onOpen, onClose }: Props) {
  useModal(onClose);
  const [text, setText] = useState('');
  const query = useDeferredValue(text);
  const [txs, setTxs] = useState<Load<Transaction[]>>(null);
  const [lines, setLines] = useState<Load<SearchLine[]>>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fail = (err: Error) => setError(err.message);
    const stops = [subscribeVisible(db, who, setTxs, fail), subscribeSearchLines(db, who, setLines, fail)];
    return () => stops.forEach((stop) => stop());
  }, [db, who]);

  const nameOf = (ledger: string, id: string) => categoryName(categories, ledger as Person | 'shared', id);
  const ready = txs !== null && lines !== null;
  const hits = useMemo(
    () => (ready && searchable(query) ? search(query, txs, lines, nameOf) : []),
    // nameOf only reads `categories`.
    [ready, query, txs, lines, categories],
  );
  const s = useMemo(() => summarize(hits), [hits]);
  const maxMonth = Math.max(1, ...s.months.map((m) => m.spent));

  return (
    <Backdrop onClose={onClose}>
      <div
        className={`${app.card} ${styles.sheet} ${own.sheet}`}
        data-ledger={who}
        role="dialog"
        aria-modal="true"
        aria-label="Пошук"
        onClick={(e) => e.stopPropagation()}
      >
        <div className={styles.form}>
          <div className={styles.head}>
            <input
              type="search"
              className={`${styles.input} ${own.query}`}
              value={text}
              autoFocus
              enterKeyHint="search"
              placeholder="пиво, Biedronka, кава, 84…"
              aria-label="Що шукати"
              onChange={(e) => setText(e.target.value)}
            />
            <button type="button" className={styles.close} aria-label="Закрити" onClick={onClose}>
              ×
            </button>
          </div>

          {error && <p className={styles.problem}>Не вдалося завантажити: {error}</p>}
          {!error && !ready && <p className={app.muted}>завантаження…</p>}
          {ready && !searchable(text) && (
            <p className={own.hint}>
              Шукає в усіх місяцях, у твоєму і спільному Журналі: нотатки, Магазини, продукти з Чеків і Витрат,
              Категорії та суми.
            </p>
          )}
          {ready && searchable(query) && hits.length === 0 && (
            <p className={app.cardText}>Нічого не знайдено за «{query.trim()}».</p>
          )}

          {hits.length > 0 && (
            <>
              <section className={own.total} aria-label="Разом">
                {s.count > 0 && (
                  <>
                    <span className={own.totalLabel}>витрачено разом</span>
                    <span className={own.totalValue}>{formatMoney(s.spent)}</span>
                    <span className={own.fact}>
                      {plural(s.count, 'витрата', 'витрати', 'витрат')}
                      {s.count > 1 && ` · у середньому ${formatMoney(s.average)}`}
                    </span>
                  </>
                )}
                {s.everyDays !== null && s.everyDays > 0 && (
                  <span className={own.fact}>приблизно раз на {plural(s.everyDays, 'день', 'дні', 'днів')}</span>
                )}
                {s.split && (
                  <span className={own.fact}>
                    особисте {formatMoney(s.split.mine)} · спільне {formatMoney(s.split.shared)}
                  </span>
                )}
                {s.topStore && (
                  <span className={own.fact}>
                    найчастіше {s.topStore.name} ×{s.topStore.count}
                  </span>
                )}
                {s.income > 0 && (
                  <span className={own.fact}>
                    доходи <span className={own.plus}>+{formatMoney(s.income)}</span>
                  </span>
                )}
              </section>

              {s.months.map((m) => (
                <section key={m.month} className={own.month} aria-label={monthLabel(m.month)}>
                  <h3 className={own.monthHead}>
                    <span>{monthLabel(m.month)}</span>
                    {m.spent > 0 && <span className={own.monthSum}>{formatMoney(m.spent)}</span>}
                  </h3>
                  {m.spent > 0 && (
                    <span className={own.bar} aria-hidden="true">
                      <span style={{ width: `${(m.spent / maxMonth) * 100}%` }} />
                    </span>
                  )}
                  <ul className={own.list}>
                    {m.hits.map((h) => (
                      <li key={h.key}>
                        <Row hit={h} who={who} nameOf={nameOf} onOpen={() => onOpen(h)} />
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </>
          )}
        </div>
      </div>
    </Backdrop>
  );
}

function Row({
  hit: h,
  who,
  nameOf,
  onOpen,
}: {
  hit: SearchHit;
  who: Person;
  nameOf: (ledger: string, id: string) => string;
  onOpen: () => void;
}) {
  const category = nameOf(h.ledger, h.categoryId);
  const day = `${Number(h.date.slice(8))} ${monthShort(monthOf(h.date))}`;
  const details = [
    day,
    h.title ? category : null,
    h.store && h.store !== h.title ? h.store : null,
    h.receiptId && !h.product ? 'з Чека' : null,
  ].filter(Boolean);
  return (
    <button type="button" className={own.row} onClick={onOpen}>
      <span className={own.main}>
        <span className={own.title}>
          {h.ledger === 'shared' && h.owner !== who && `${PERSON_MARK[h.owner]} `}
          {h.title || category}
          {h.ledger === 'shared' && <span className={ledgerStyles.badge}>спільне</span>}
        </span>
        <span className={own.note}>{details.join(' · ')}</span>
      </span>
      <span className={own.amount} data-tone={h.kind === 'income' ? 'plus' : undefined}>
        {h.kind === 'income' ? '+' : ''}
        {formatMoney(h.amount)}
      </span>
    </button>
  );
}
