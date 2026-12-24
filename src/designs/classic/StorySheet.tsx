import { useEffect, useState } from 'react';
import type { FirebaseApp } from 'firebase/app';
import type { Firestore } from 'firebase/firestore';
import { categoryName, type Category } from '../../data/categories';
import { addMonths, dateLabel, monthGenitive, monthOf, today, type Month } from '../../data/dates';
import { formatMoney, formatMoneyWhole } from '../../data/money';
import { percentChange } from '../../data/overview';
import { storyFacts, tooQuiet, type Story, type StoryCard, type StoryFacts } from '../../data/story';
import { loadStory, saveStory, type SavedStory } from '../../data/storyStore';
import type { LedgerId, Person } from '../../data/types';
import { useModal } from '../../hooks/useModal';
import { useOnline } from '../../hooks/useOnline';
import { useOverview } from '../../hooks/useOverview';
import { PERSON_MARK } from './people';
import app from './App.module.css';
import styles from './Sheet.module.css';
import ov from './Overview.module.css';
import own from './Story.module.css';
import { Backdrop } from './Backdrop';

/** Which month's story the Ledger offers: a past month shown, or last month in a new month's first week. */
export function storyMonth(shown: Month, now = today()): Month | null {
  const current = monthOf(now);
  if (shown < current) return shown;
  if (shown === current && Number(now.slice(8)) <= 7) return addMonths(current, -1);
  return null;
}

/** "Підсумки листопада ✨": the Ledger's way into a month's story, with its title once made. */
export function StoryEntry({
  db,
  ledger,
  month,
  inline = false,
  className = '',
  onOpen,
}: {
  db: Firestore;
  ledger: LedgerId;
  month: Month;
  /** A row inside another card (the month picked in «Статистика») rather than a card of its own. */
  inline?: boolean;
  className?: string;
  onOpen: () => void;
}) {
  const [title, setTitle] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    setTitle(null);
    loadStory(db, ledger, month).then(
      (s) => live && setTitle(s?.story.title ?? null),
      () => {},
    );
    return () => {
      live = false;
    };
  }, [db, ledger, month]);

  if (inline)
    return (
      <button type="button" className={`${own.inlineEntry} ${className}`} onClick={onOpen}>
        <span className={own.inlineTitle}>✨ Підсумки {monthGenitive(month)}</span>
        <span className={own.entryText}>{title ? `«${title}»` : 'AI розповість, яким був місяць'}</span>
        <span className={own.inlineMore} aria-hidden="true">
          →
        </span>
      </button>
    );

  return (
    <button
      type="button"
      className={`${app.card} ${ov.card} ${own.entry} ${className}`}
      data-ledger={ledger}
      onClick={onOpen}
    >
      <span className={ov.cardHead}>
        <span className={app.cardTitle}>Підсумки {monthGenitive(month)} ✨</span>
        <span className={ov.cardMore} aria-hidden="true">
          відкрити →
        </span>
      </span>
      <span className={own.entryText}>{title ? `«${title}»` : 'AI розповість, яким був місяць'}</span>
    </button>
  );
}

type State =
  | { name: 'loading' }
  | { name: 'making' }
  | { name: 'ready'; saved: SavedStory }
  | { name: 'quiet' }
  | { name: 'failed'; message: string };

interface Props {
  firebaseApp: FirebaseApp;
  db: Firestore;
  who: Person;
  ledger: LedgerId;
  month: Month;
  categories: Category[];
  onClose: () => void;
}

function errorMessage(err: unknown): string {
  const text = err instanceof Error ? err.message : String(err);
  if (/quota|429|RESOURCE_EXHAUSTED/i.test(text))
    return 'Безкоштовний ліміт Gemini на зараз вичерпано. Спробуй пізніше.';
  if (/network|fetch|offline/i.test(text)) return 'Немає зв’язку з Gemini. Перевір інтернет.';
  return `Не вдалося: ${text}`;
}

/** «Підсумки місяця»: a saved story, or one made now from the month's numbers. */
export function StorySheet({ firebaseApp, db, who, ledger, month, categories, onClose }: Props) {
  useModal(onClose);
  const online = useOnline();
  const [state, setState] = useState<State>({ name: 'loading' });
  const [remake, setRemake] = useState(0);
  // The months up to this one, for the facts; only read when a story is made.
  const overview = useOverview(db, ledger, month, false, categories);

  useEffect(() => {
    let live = true;
    loadStory(db, ledger, month).then(
      (saved) => live && setState(saved ? { name: 'ready', saved } : { name: 'making' }),
      (err: unknown) => live && setState({ name: 'failed', message: errorMessage(err) }),
    );
    return () => {
      live = false;
    };
  }, [db, ledger, month]);

  const making = state.name === 'making';
  const ready = overview.status === 'ready';
  useEffect(() => {
    if (!making || !ready || overview.status !== 'ready') return;
    if (!online) {
      setState({ name: 'failed', message: 'Підсумки пише Gemini, тож для них потрібен інтернет.' });
      return;
    }
    let live = true;
    (async () => {
      const [{ loadPricePoints }, { writeStory }] = await Promise.all([
        import('../../data/priceStore'),
        import('../../data/storyAI'),
      ]);
      const points = await loadPricePoints(db, who).catch(() => []);
      const facts = storyFacts(ledger, month, overview.txs, overview.debts, points, (l, id) =>
        categoryName(categories, l, id),
      );
      if (tooQuiet(facts)) {
        if (live) setState({ name: 'quiet' });
        return;
      }
      const story = await writeStory(firebaseApp, facts);
      const saved = { story, facts };
      saveStory(db, who, saved).catch(() => {});
      if (live) setState({ name: 'ready', saved });
    })().catch((err: unknown) => live && setState({ name: 'failed', message: errorMessage(err) }));
    return () => {
      live = false;
    };
    // `overview` is read once it is ready; `remake` asks for a new story.
  }, [making, ready, remake]);

  return (
    <Backdrop onClose={onClose}>
      <div
        className={`${app.card} ${styles.sheet} ${own.sheet}`}
        data-ledger={ledger}
        role="dialog"
        aria-modal="true"
        aria-label={`Підсумки ${monthGenitive(month)}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className={styles.form}>
          <div className={styles.head}>
            <span className={own.kicker}>
              Підсумки {monthGenitive(month)} {month.slice(0, 4)} ✨{ledger === 'shared' ? ' · спільні' : ''}
            </span>
            <button type="button" className={styles.close} aria-label="Закрити" onClick={onClose}>
              ×
            </button>
          </div>

          {(state.name === 'loading' || state.name === 'making') && (
            <div className={own.thinking}>
              <span className={own.spark} aria-hidden="true">
                ✨
              </span>
              <p>{state.name === 'making' ? 'Gemini переглядає місяць…' : 'завантаження…'}</p>
            </div>
          )}
          {state.name === 'quiet' && (
            <p className={app.cardText}>У цьому місяці замало витрат, щоб було що підсумувати.</p>
          )}
          {state.name === 'failed' && <p className={styles.problem}>{state.message}</p>}
          {state.name === 'ready' && <StoryView story={state.saved.story} facts={state.saved.facts} />}

          {(state.name === 'ready' || state.name === 'failed') && (
            <button
              type="button"
              className={app.button}
              disabled={!online}
              onClick={() => {
                setState({ name: 'making' });
                setRemake((n) => n + 1);
              }}
            >
              {state.name === 'ready' ? 'Написати наново' : 'Спробувати ще раз'}
            </button>
          )}
          {state.name === 'ready' && (
            <p className={own.note}>
              Тексти пише Gemini з цифр, які порахував застосунок; суми й графіки — справжні, на день створення.
            </p>
          )}
        </div>
      </div>
    </Backdrop>
  );
}

const signedChange = (c: number | null) => (c === null ? null : `${c > 0 ? '↑' : c < 0 ? '↓' : ''} ${Math.abs(c)}%`);

function StoryView({ story, facts: f }: { story: Story; facts: StoryFacts }) {
  const change = f.usualSpent ? percentChange(f.usualSpent, f.spent) : null;
  return (
    <>
      <header className={own.hero}>
        <h2 className={own.title}>{story.title}</h2>
        <p className={own.summary}>{story.summary}</p>
        <div className={own.tiles}>
          <span className={own.tile}>
            <span className={own.tileLabel}>витрачено</span>
            <strong>{formatMoneyWhole(f.spent)}</strong>
            {change !== null && (
              <span className={own.tileNote} data-tone={change > 5 ? 'minus' : change < -5 ? 'plus' : undefined}>
                {signedChange(change)} від звичного
              </span>
            )}
          </span>
          {f.income !== null && f.income > 0 && (
            <span className={own.tile}>
              <span className={own.tileLabel}>доходи</span>
              <strong>{formatMoneyWhole(f.income)}</strong>
              <span className={own.tileNote}>витрачено {Math.round((f.spent / f.income) * 100)}%</span>
            </span>
          )}
          {f.paid && (
            <span className={own.tile}>
              <span className={own.tileLabel}>платили</span>
              <strong>
                {PERSON_MARK.her} {formatMoneyWhole(f.paid.her)}
              </strong>
              <span className={own.tileNote}>
                {PERSON_MARK.his} {formatMoneyWhole(f.paid.his)}
              </span>
            </span>
          )}
        </div>
      </header>

      {story.cards.map((c, i) => (
        <section key={i} className={own.card} data-kind={c.kind}>
          <h3 className={own.cardTitle}>
            <span aria-hidden="true">{ICON[c.kind]}</span> {c.title}
          </h3>
          <p className={own.cardText}>{c.text}</p>
          <Picture card={c} facts={f} />
        </section>
      ))}
    </>
  );
}

const ICON: Record<StoryCard['kind'], string> = {
  category: '📊',
  expense: '🔎',
  pattern: '🗓',
  price: '🏷',
  tip: '💡',
};

const WEEKDAYS = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'нд'];
const WEEKS = ['1–7', '8–14', '15–21', '22–28', '29+'];
const PER: Record<string, string> = { kg: 'кг', l: 'л', pcs: 'шт' };

/** Each card's picture, drawn from the saved facts. */
function Picture({ card, facts: f }: { card: StoryCard; facts: StoryFacts }) {
  if (card.kind === 'category' || card.kind === 'tip') {
    const rows = card.refs.map((r) => f.categories.find((c) => c.key === r)).filter((c) => c !== undefined);
    if (!rows.length) return null;
    const max = Math.max(1, ...rows.map((c) => Math.max(c.amount, c.usual ?? 0)));
    return (
      <ul className={own.pairs}>
        {rows.map((c) => (
          <li key={c.key}>
            <span className={own.pairHead}>
              <span>{c.name}</span>
              <span className={own.money}>{formatMoneyWhole(c.amount)}</span>
            </span>
            <Bar value={c.amount} max={max} />
            {c.usual !== null && (
              <>
                <Bar value={c.usual} max={max} usual />
                <span className={own.meta}>звичайно {formatMoneyWhole(c.usual)}</span>
              </>
            )}
          </li>
        ))}
      </ul>
    );
  }

  if (card.kind === 'expense') {
    const rows = card.refs.map((r) => f.expenses.find((e) => e.id === r)).filter((e) => e !== undefined);
    return (
      <ul className={own.pairs}>
        {rows.map((e) => {
          const times = e.usualOne ? e.amount / e.usualOne : null;
          return (
            <li key={e.id}>
              <span className={own.pairHead}>
                <span>{e.name}</span>
                <span className={own.money}>{formatMoney(e.amount)}</span>
              </span>
              <span className={own.meta}>
                {dateLabel(e.date)} · {e.category}
                {e.usualOne !== null &&
                  times !== null &&
                  ` · звичайна тут ${formatMoneyWhole(e.usualOne)}${times >= 1.5 ? `, у ${times.toFixed(times < 10 ? 1 : 0).replace('.', ',')} раза більше` : ''}`}
              </span>
            </li>
          );
        })}
      </ul>
    );
  }

  if (card.kind === 'price') {
    const rows = card.refs.map((r) => f.prices.find((p) => p.name === r)).filter((p) => p !== undefined);
    return (
      <ul className={own.prices}>
        {rows.map((p) => (
          <li key={p.name}>
            <span>{p.name}</span>
            <span className={own.money}>
              {formatMoney(p.before)} → {formatMoney(p.now)}/{PER[p.unit]}
            </span>
            <span className={own.change} data-tone={p.change > 0 ? 'minus' : 'plus'}>
              {p.change > 0 ? '+' : '−'}
              {Math.abs(p.change)}%
            </span>
          </li>
        ))}
      </ul>
    );
  }

  // A pattern: weekdays, weeks, or one Store.
  const ref = card.refs[0];
  if (ref === 'weekdays' || ref === 'weeks') {
    const values = ref === 'weekdays' ? f.weekdays : f.weeks;
    const labels = ref === 'weekdays' ? WEEKDAYS : WEEKS;
    const max = Math.max(1, ...values);
    const top = values.indexOf(Math.max(...values));
    return (
      <div
        className={own.columns}
        role="img"
        aria-label={labels.map((l, i) => `${l}: ${formatMoneyWhole(values[i])}`).join(', ')}
      >
        {values.map((v, i) => (
          <span key={labels[i]} className={own.column}>
            <span className={own.columnValue}>{v > 0 ? formatMoneyWhole(v).replace(/\s?zł$/, '') : ''}</span>
            <span
              className={own.columnBar}
              data-top={i === top}
              style={{ height: `${Math.max(2, (v / max) * 64)}px` }}
            />
            <span className={own.columnLabel}>{labels[i]}</span>
          </span>
        ))}
      </div>
    );
  }
  const store = f.stores.find((s) => `store:${s.name}` === ref);
  if (!store) return null;
  return (
    <p className={own.storeLine}>
      <strong>{store.name}</strong> · {store.visits} {store.visits === 1 ? 'Чек' : store.visits < 5 ? 'Чеки' : 'Чеків'}{' '}
      · <span className={own.money}>{formatMoneyWhole(store.amount)}</span>
    </p>
  );
}

function Bar({ value, max, usual = false }: { value: number; max: number; usual?: boolean }) {
  return (
    <span className={own.bar} data-usual={usual} aria-hidden="true">
      <span style={{ width: `${(value / max) * 100}%` }} />
    </span>
  );
}
