import { useCallback, useId, useState, type FormEvent } from 'react';
import type { Firestore } from 'firebase/firestore';
import {
  LEDGER_KINDS,
  NAME_MAX,
  categoriesOf,
  nameProblem,
  nameSuggestions,
  nextOrder,
  type Category,
  type CategoryKind,
} from '../../data/categories';
import {
  createCategory,
  deleteCategory,
  renameCategory,
  setCategoryArchived,
  setCategoryDeduction,
} from '../../data/categoryStore';
import { categoryInUse } from '../../data/transactionStore';
import { CategorySheet } from './CategorySheet';
import type { LedgerId, Person } from '../../data/types';
import app from './App.module.css';
import styles from './Categories.module.css';

const KIND_TITLES: Record<CategoryKind, string> = { expense: 'Витрати', income: 'Доходи' };

interface Props {
  db: Firestore;
  who: Person;
  categories: Category[];
}

/** Manages Categories of your own Ledger and the shared one. */
export function CategoriesScreen({ db, who, categories }: Props) {
  const [ledger, setLedger] = useState<LedgerId>(who);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<{ ledger: LedgerId; id: string } | null>(null);
  // Looked up on every render, so a rename shows in the open sheet.
  const openCategory = open && categories.find((c) => c.ledger === open.ledger && c.id === open.id);
  const closeSheet = useCallback(() => setOpen(null), []);

  // Writes apply locally at once; a rejection arrives later from the server.
  const write = (p: Promise<void>) =>
    p.catch((err: unknown) => setError(`Не вдалося зберегти: ${err instanceof Error ? err.message : String(err)}`));

  // A Category with Transactions is archived instead; the check needs the server.
  async function remove(c: Category) {
    let used: boolean;
    try {
      used = await categoryInUse(db, who, c);
    } catch {
      setError('Щоб видалити Категорію, потрібен інтернет: треба перевірити, чи немає в ній Транзакцій.');
      return;
    }
    if (!used) write(deleteCategory(db, c));
    else if (confirm(`У «${c.name}» є Транзакції, тому її не можна видалити. Перенести в архів?`)) {
      write(setCategoryArchived(db, c, true));
    }
  }

  return (
    <div className={styles.screen} data-ledger={ledger}>
      <div className={styles.switch} role="group" aria-label="Журнал" data-decor="switch">
        {([who, 'shared'] as const).map((l) => (
          <button
            key={l}
            type="button"
            className={styles.switchBtn}
            data-ledger={l}
            aria-pressed={ledger === l}
            onClick={() => setLedger(l)}
          >
            {l === 'shared' ? 'Спільний' : 'Мій'}
          </button>
        ))}
      </div>

      {error && (
        <div className={styles.error} role="alert">
          <span>{error}</span>
          <button type="button" className={styles.iconBtn} aria-label="Закрити" onClick={() => setError(null)}>
            ×
          </button>
        </div>
      )}

      {LEDGER_KINDS[ledger].map((kind) => (
        <KindSection
          key={`${ledger}-${kind}`}
          ledger={ledger}
          kind={kind}
          all={categories}
          onCreate={(name, order) => write(createCategory(db, ledger, kind, name, order).saved)}
          onRename={(c, name) => write(renameCategory(db, c, name))}
          onArchive={(c, archived) => write(setCategoryArchived(db, c, archived))}
          onDeduction={(c, on) => write(setCategoryDeduction(db, c, on))}
          onDelete={(c) => void remove(c)}
          onOpen={(c) => setOpen({ ledger: c.ledger, id: c.id })}
        />
      ))}

      {openCategory && (
        <CategorySheet
          db={db}
          who={who}
          category={openCategory}
          categories={categories}
          onClose={closeSheet}
          onError={setError}
        />
      )}
    </div>
  );
}

interface SectionProps {
  ledger: LedgerId;
  kind: CategoryKind;
  all: Category[];
  onCreate: (name: string, order: number) => void;
  onRename: (c: Category, name: string) => void;
  onArchive: (c: Category, archived: boolean) => void;
  onDeduction: (c: Category, on: boolean) => void;
  onDelete: (c: Category) => void;
  onOpen: (c: Category) => void;
}

function KindSection({
  ledger,
  kind,
  all,
  onCreate,
  onRename,
  onArchive,
  onDeduction,
  onDelete,
  onOpen,
}: SectionProps) {
  const siblings = categoriesOf(all, ledger, kind);
  const active = siblings.filter((c) => !c.archived);
  const archived = siblings.filter((c) => c.archived);

  return (
    <section className={app.card} data-ledger={ledger}>
      <h2 className={app.cardTitle}>{KIND_TITLES[kind]}</h2>
      <ul className={styles.list}>
        {active.map((c) => (
          <CategoryRow
            key={c.id}
            category={c}
            siblings={siblings}
            onRename={onRename}
            onArchive={onArchive}
            onDeduction={onDeduction}
            onDelete={onDelete}
            onOpen={onOpen}
          />
        ))}
      </ul>

      <AddCategory
        siblings={siblings}
        suggestions={nameSuggestions(all, ledger, kind)}
        onAdd={(name) => onCreate(name, nextOrder(siblings))}
      />

      {archived.length > 0 && (
        <details className={styles.archive}>
          <summary>Архів ({archived.length})</summary>
          <ul className={styles.list}>
            {archived.map((c) => (
              <CategoryRow
                key={c.id}
                category={c}
                siblings={siblings}
                onRename={onRename}
                onArchive={onArchive}
                onDeduction={onDeduction}
                onDelete={onDelete}
                onOpen={onOpen}
              />
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

interface RowProps {
  category: Category;
  siblings: Category[];
  onRename: (c: Category, name: string) => void;
  onArchive: (c: Category, archived: boolean) => void;
  onDeduction: (c: Category, on: boolean) => void;
  onDelete: (c: Category) => void;
  onOpen: (c: Category) => void;
}

function CategoryRow({ category: c, siblings, onRename, onArchive, onDeduction, onDelete, onOpen }: RowProps) {
  // Taxes and the like: a personal expense Category can be taken from income instead.
  const canDeduct = c.kind === 'expense' && c.ledger !== 'shared' && !c.isOther;
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(c.name);
  const [deduct, setDeduct] = useState(Boolean(c.deduction));
  const problem = editing ? nameProblem(draft, siblings, c.id) : null;

  function save(e: FormEvent) {
    e.preventDefault();
    if (problem) return;
    if (draft !== c.name) onRename(c, draft);
    if (canDeduct && deduct !== Boolean(c.deduction)) onDeduction(c, deduct);
    setEditing(false);
  }

  if (editing) {
    return (
      <li className={styles.row}>
        <form className={styles.editForm} onSubmit={save}>
          <input
            className={styles.input}
            value={draft}
            maxLength={NAME_MAX}
            autoFocus
            aria-label="Нова назва"
            aria-invalid={Boolean(problem)}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => e.key === 'Escape' && setEditing(false)}
          />
          <button type="submit" className={app.buttonPrimary} disabled={Boolean(problem)}>
            Зберегти
          </button>
          <button type="button" className={app.button} onClick={() => setEditing(false)}>
            Скасувати
          </button>
          {canDeduct && (
            <label className={styles.deduct}>
              <input type="checkbox" checked={deduct} onChange={(e) => setDeduct(e.target.checked)} />
              <span>
                з доходу: податки, ZUS тощо — не витрата, а віднімаються з доходу; у Журналі можна вказати вид
              </span>
            </label>
          )}
          {problem && <p className={styles.problem}>{problem}</p>}
        </form>
      </li>
    );
  }

  return (
    <li className={styles.row} data-archived={c.archived}>
      <button type="button" className={styles.name} title="Транзакції цієї Категорії" onClick={() => onOpen(c)}>
        {c.name}
      </button>
      {c.deduction && (
        <span className={styles.badge} title="Не витрата: віднімається з доходу">
          з доходу
        </span>
      )}
      {c.isOther ? (
        <span className={styles.badge} title="Сюди потрапляє все, для чого немає Категорії. Її не можна змінити.">
          завжди є
        </span>
      ) : (
        <span className={styles.rowActions}>
          {!c.archived && (
            <button
              type="button"
              className={styles.iconBtn}
              aria-label={`Перейменувати «${c.name}»`}
              onClick={() => {
                setDraft(c.name);
                setDeduct(Boolean(c.deduction));
                setEditing(true);
              }}
            >
              ✎
            </button>
          )}
          <button type="button" className={styles.textBtn} onClick={() => onArchive(c, !c.archived)}>
            {c.archived ? 'повернути' : 'в архів'}
          </button>
          <button
            type="button"
            className={styles.iconBtn}
            aria-label={`Видалити «${c.name}»`}
            onClick={() => {
              if (confirm(`Видалити Категорію «${c.name}»?`)) onDelete(c);
            }}
          >
            ×
          </button>
        </span>
      )}
    </li>
  );
}

function AddCategory({
  siblings,
  suggestions,
  onAdd,
}: {
  siblings: Category[];
  suggestions: string[];
  onAdd: (name: string) => void;
}) {
  const [name, setName] = useState('');
  const [touched, setTouched] = useState(false);
  const listId = useId();
  const problem = name ? nameProblem(name, siblings) : null;

  function submit(e: FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (!name || problem) return;
    onAdd(name);
    setName('');
    setTouched(false);
  }

  return (
    <form className={styles.addForm} onSubmit={submit}>
      <input
        className={styles.input}
        value={name}
        maxLength={NAME_MAX}
        placeholder="Нова Категорія"
        aria-label="Нова Категорія"
        list={listId}
        aria-invalid={Boolean(touched && problem)}
        onChange={(e) => setName(e.target.value)}
      />
      <datalist id={listId}>
        {suggestions.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
      <button type="submit" className={app.buttonPrimary} disabled={!name || Boolean(problem)}>
        Додати
      </button>
      {problem && <p className={styles.problem}>{problem}</p>}
    </form>
  );
}
