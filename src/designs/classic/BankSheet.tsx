import { useRef, useState } from 'react';
import type { FirebaseApp } from 'firebase/app';
import type { Firestore } from 'firebase/firestore';
import { duplicateRange, findDuplicates, moveRow, withRate, type BankRow, type Recorded } from '../../data/bank';
import type { BankFile } from '../../data/bankScan';
import { categoriesOf, type Category } from '../../data/categories';
import { formatCurrency, formatRate, nbpRate } from '../../data/currency';
import { dateShort, isIsoDate, today } from '../../data/dates';
import { prepareImage, toBase64 } from '../../data/image';
import { amountInputValue, formatMoney, parseAmount } from '../../data/money';
import { fromWhose, owedFor, whoseOf, WHOSE, type Whose } from '../../data/split';
import { loadRecorded, saveBankRows } from '../../data/transactionStore';
import { NOTE_MAX } from '../../data/transactions';
import type { LedgerId, Person } from '../../data/types';
import { useModal } from '../../hooks/useModal';
import { useOnline } from '../../hooks/useOnline';
import { PERSON_MARK } from './people';
import { whoseLabel } from './TransactionSheet';
import app from './App.module.css';
import styles from './Sheet.module.css';
import scan from './ScanSheet.module.css';
import own from './BankSheet.module.css';
import { Backdrop } from './Backdrop';

interface Props {
  firebaseApp: FirebaseApp;
  db: Firestore;
  who: Person;
  categories: Category[];
  /** The Ledger the payments go to by default. */
  startLedger: LedgerId;
  onSaved: (date: string) => void;
  onClose: () => void;
  onError: (message: string) => void;
}

type Step =
  | { name: 'pick' }
  | { name: 'reading'; count: number }
  | { name: 'failed'; files: BankFile[] | null; message: string }
  | { name: 'review'; rows: BankRow[]; recorded: Recorded[]; checked: boolean };

/** At most this many files at once, and this much in all: the request to Gemini has a size limit. */
const FILES_MAX = 10;
const BYTES_MAX = 12 * 1024 * 1024;

function errorMessage(err: unknown): string {
  const text = err instanceof Error ? err.message : String(err);
  if (/quota|429|RESOURCE_EXHAUSTED/i.test(text)) {
    return 'Безкоштовний ліміт Gemini на зараз вичерпано. Спробуй трохи пізніше.';
  }
  if (/network|fetch|offline/i.test(text)) return 'Немає зв’язку з Gemini. Перевір інтернет.';
  return `Не вдалося прочитати: ${text}`;
}

/** Screenshots are shrunk like Receipt photos, a bit larger: a long list has small text. PDFs go as they are. */
async function prepare(files: File[]): Promise<BankFile[]> {
  if (files.length > FILES_MAX) throw new Error(`Не більше ${FILES_MAX} файлів за раз.`);
  const out: BankFile[] = [];
  let bytes = 0;
  for (const f of files) {
    if (f.type === 'application/pdf') {
      bytes += f.size;
      if (bytes > BYTES_MAX) throw new Error('Файли завеликі: PDF разом до 12 МБ.');
      out.push({ base64: await toBase64(f), mimeType: 'application/pdf', name: f.name });
    } else {
      const image = await prepareImage(f, 2400);
      URL.revokeObjectURL(image.previewUrl);
      bytes += (image.base64.length * 3) / 4;
      if (bytes > BYTES_MAX) throw new Error('Забагато скріншотів за раз: спробуй менше.');
      out.push({ base64: image.base64, mimeType: 'image/jpeg', name: f.name });
    }
  }
  return out;
}

/** Expenses from banking screenshots or a statement: Gemini reads them, the person reviews and saves. */
export function BankSheet({ firebaseApp, db, who, categories, startLedger, onSaved, onClose, onError }: Props) {
  const [ledger, setLedger] = useState<LedgerId>(startLedger);
  const [step, setStep] = useState<Step>({ name: 'pick' });
  const online = useOnline();
  const fileInput = useRef<HTMLInputElement>(null);
  useModal(onClose);

  async function read(files: BankFile[]) {
    setStep({ name: 'reading', count: files.length });
    try {
      const { scanBank } = await import('../../data/bankScan');
      const found = await scanBank(firebaseApp, files, ledger, categories);
      // Payments shown in another currency: to złoty at NBP's rate for their day.
      const rows = await Promise.all(
        found.map((r) =>
          r.foreignCurrency
            ? nbpRate(r.foreignCurrency, r.date, today()).then(
                (x) => withRate(r, x.rate),
                () => r,
              )
            : r,
        ),
      );
      if (rows.length === 0) {
        setStep({ name: 'failed', files, message: 'Не знайшла жодної витрати. Спробуй інший скріншот.' });
        return;
      }
      const range = duplicateRange(rows);
      let recorded: Recorded[] = [];
      let checked = true;
      try {
        if (range) recorded = await loadRecorded(db, who, range[0], range[1]);
      } catch {
        checked = false;
      }
      const dups = findDuplicates(rows, recorded);
      setStep({ name: 'review', rows: rows.map((r) => ({ ...r, include: !dups.has(r.key) })), recorded, checked });
    } catch (err) {
      setStep({ name: 'failed', files, message: errorMessage(err) });
    }
  }

  async function onFiles(list: FileList | null) {
    if (!list || list.length === 0) return;
    try {
      await read(await prepare([...list]));
    } catch (err) {
      setStep({
        name: 'failed',
        files: null,
        message: `Не вдалося відкрити файл: ${err instanceof Error ? err.message : String(err)}`,
      });
    }
  }

  function save(rows: BankRow[]) {
    const nameOf = (l: LedgerId, id: string) => categories.find((c) => c.ledger === l && c.id === id)?.name ?? '';
    saveBankRows(db, who, rows, (r) => [nameOf(r.ledger, r.categoryId), r.merchant].filter(Boolean).join(' · ')).catch(
      (err: unknown) => onError(`Не вдалося зберегти: ${err instanceof Error ? err.message : String(err)}`),
    );
    onSaved(rows.map((r) => r.date).sort()[rows.length - 1]);
  }

  return (
    <Backdrop onClose={onClose}>
      <div
        className={`${app.card} ${styles.sheet} ${scan.sheet}`}
        data-ledger={ledger}
        role="dialog"
        aria-modal="true"
        aria-label="З банку"
        onClick={(e) => e.stopPropagation()}
      >
        <div className={styles.form}>
          <div className={styles.head}>
            <h2 className={scan.title}>З банку</h2>
            <button type="button" className={styles.close} aria-label="Закрити" onClick={onClose}>
              ×
            </button>
          </div>

          <input
            ref={fileInput}
            type="file"
            accept="image/*,application/pdf"
            multiple
            hidden
            onChange={(e) => {
              void onFiles(e.target.files);
              e.target.value = '';
            }}
          />

          {step.name === 'pick' && (
            <>
              <fieldset className={styles.fieldset}>
                <legend className={styles.label}>Куди записати</legend>
                <div className={styles.segmented} role="radiogroup" aria-label="Журнал">
                  {([who, 'shared'] as const).map((l) => (
                    <button
                      key={l}
                      type="button"
                      role="radio"
                      aria-checked={ledger === l}
                      className={styles.segment}
                      onClick={() => setLedger(l)}
                    >
                      {l === 'shared' ? 'Спільний' : 'Мій'}
                    </button>
                  ))}
                </div>
                <p className={scan.hint}>Кожну витрату потім можна зробити спільною чи поділити.</p>
              </fieldset>

              {online ? (
                <>
                  <button
                    type="button"
                    className={`${app.buttonPrimary} ${scan.big}`}
                    onClick={() => fileInput.current?.click()}
                  >
                    🏦 Обрати скріншоти або PDF
                  </button>
                  <p className={scan.hint}>
                    Скріншот оплати чи переказу, кілька скріншотів списку операцій одразу або виписка PDF. Беру лише
                    витрати; надходження пропускаю.
                  </p>
                </>
              ) : (
                <p className={styles.problem}>Без інтернету імпорт недоступний: виписку читає Gemini онлайн.</p>
              )}
            </>
          )}

          {step.name === 'reading' && (
            <div className={scan.reading}>
              <span className={own.spinner} aria-hidden="true">
                🏦
              </span>
              <p className={scan.readingText}>Читаю {step.count === 1 ? 'файл' : `файли (${step.count})`}…</p>
            </div>
          )}

          {step.name === 'failed' && (
            <>
              <p className={styles.problem}>{step.message}</p>
              <div className={styles.actions}>
                <button type="button" className={app.button} onClick={() => fileInput.current?.click()}>
                  Інші файли
                </button>
                {step.files && (
                  <button
                    type="button"
                    className={`${app.buttonPrimary} ${styles.save}`}
                    onClick={() => step.files && void read(step.files)}
                  >
                    Спробувати ще раз
                  </button>
                )}
              </div>
            </>
          )}

          {step.name === 'review' && (
            <Review
              who={who}
              categories={categories}
              initial={step.rows}
              recorded={step.recorded}
              checked={step.checked}
              onSave={save}
              onRetake={() => fileInput.current?.click()}
            />
          )}
        </div>
      </div>
    </Backdrop>
  );
}

interface ReviewProps {
  who: Person;
  categories: Category[];
  initial: BankRow[];
  recorded: Recorded[];
  /** False when the duplicate check couldn't run. */
  checked: boolean;
  onSave: (rows: BankRow[]) => void;
  onRetake: () => void;
}

function Review({ who, categories, initial, recorded, checked, onSave, onRetake }: ReviewProps) {
  const [rows, setRows] = useState(initial);
  const [badRows, setBadRows] = useState<ReadonlySet<string>>(new Set());
  const dups = findDuplicates(rows, recorded);
  const chosen = rows.filter((r) => r.include);
  const sum = chosen.reduce((s, r) => s + r.amount, 0);
  const owed = chosen.reduce((s, r) => s + owedFor(r.amount, r.split), 0);
  const valid = chosen.every((r) => !badRows.has(r.key) && isIsoDate(r.date));

  const setRow = (key: string, change: (r: BankRow) => BankRow) =>
    setRows((list) => list.map((r) => (r.key === key ? change(r) : r)));

  const markBad = (key: string, bad: boolean) =>
    setBadRows((s) => {
      const next = new Set(s);
      if (bad) next.add(key);
      else next.delete(key);
      return next;
    });

  return (
    <>
      {!checked && <p className={scan.warn}>Не вдалося перевірити, чи щось із цього вже записано.</p>}
      <div className={scan.lines}>
        <span className={styles.label}>
          Знайдено ({rows.length}), обрано {chosen.length}
        </span>
        {rows.map((r) => (
          <RowEditor
            key={r.key}
            who={who}
            row={r}
            duplicate={dups.get(r.key) ?? null}
            categories={categories}
            onChange={(change) => setRow(r.key, change)}
            onValid={(ok) => markBad(r.key, !ok)}
          />
        ))}
      </div>

      {chosen.length > 0 && (
        <div className={scan.preview}>
          <span className={styles.label}>Буде записано</span>
          <ul>
            <li>
              <span>
                {chosen.length} {chosen.length === 1 ? 'витрата' : chosen.length < 5 ? 'витрати' : 'витрат'}
              </span>
              <span className={scan.money}>{formatMoney(sum)}</span>
            </li>
            {owed > 0 && (
              <li>
                <span>
                  Борг: {PERSON_MARK[who === 'her' ? 'his' : 'her']} {who === 'her' ? 'винен' : 'винна'}{' '}
                  {PERSON_MARK[who]}
                </span>
                <span className={scan.money}>{formatMoney(owed)}</span>
              </li>
            )}
          </ul>
        </div>
      )}

      <div className={styles.actions}>
        <button type="button" className={app.button} onClick={onRetake}>
          Інші файли
        </button>
        <button
          type="button"
          className={`${app.buttonPrimary} ${styles.save}`}
          disabled={chosen.length === 0 || !valid}
          onClick={() => onSave(chosen)}
        >
          Зберегти
        </button>
      </div>
    </>
  );
}

interface RowProps {
  who: Person;
  row: BankRow;
  duplicate: Recorded | null;
  categories: Category[];
  onChange: (change: (r: BankRow) => BankRow) => void;
  onValid: (ok: boolean) => void;
}

function RowEditor({ who, row, duplicate, categories, onChange, onValid }: RowProps) {
  const [amountText, setAmountText] = useState(amountInputValue(row.amount));
  const choices = categoriesOf(categories, row.ledger, 'expense').filter((c) => !c.archived);

  return (
    <div className={`${scan.line} ${own.row}`} data-ledger={row.ledger} data-off={!row.include}>
      <div className={scan.lineTop}>
        <label className={own.include} title={row.include ? 'Записати' : 'Пропустити'}>
          <input
            type="checkbox"
            aria-label="Записати"
            checked={row.include}
            onChange={(e) => {
              const v = e.target.checked;
              onChange((r) => ({ ...r, include: v }));
            }}
          />
        </label>
        <input
          type="date"
          className={`${styles.input} ${own.date}`}
          value={row.date}
          aria-label="Дата"
          disabled={!row.include}
          onChange={(e) => {
            const v = e.target.value;
            onChange((r) => ({ ...r, date: v }));
          }}
        />
        <select
          className={scan.ledgerBtn}
          value={whoseOf(row.ledger === 'shared', row.split)}
          aria-label="Чия витрата"
          disabled={!row.include}
          onChange={(e) => {
            const { shared, split } = fromWhose(e.target.value as Whose);
            onChange((r) => moveRow(r, shared ? 'shared' : who, split, categories));
          }}
        >
          {WHOSE.map((w) => (
            <option key={w} value={w}>
              {whoseLabel(w, who)}
            </option>
          ))}
        </select>
      </div>

      <input
        className={`${styles.input} ${scan.name}`}
        value={row.merchant}
        maxLength={NOTE_MAX}
        placeholder="кому заплачено"
        aria-label="Опис"
        disabled={!row.include}
        onChange={(e) => {
          const v = e.target.value;
          onChange((r) => ({ ...r, merchant: v }));
        }}
      />

      <div className={scan.lineMain}>
        <select
          className={`${styles.input} ${scan.select}`}
          value={row.categoryId}
          aria-label="Категорія"
          disabled={!row.include}
          onChange={(e) => {
            const v = e.target.value;
            onChange((r) => ({ ...r, categoryId: v }));
          }}
        >
          {choices.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <span className={scan.inline}>
          <input
            className={`${styles.input} ${scan.money}`}
            value={amountText}
            inputMode="decimal"
            aria-label="Сума"
            aria-invalid={parseAmount(amountText) === null}
            disabled={!row.include}
            onChange={(e) => {
              const v = e.target.value;
              setAmountText(v);
              const g = parseAmount(v);
              onValid(g !== null);
              if (g !== null) onChange((r) => ({ ...r, amount: g }));
            }}
          />
          zł
        </span>
      </div>

      {duplicate && (
        <p className={scan.warn}>
          Схоже, вже записано: {duplicate.label} · {dateShort(duplicate.date)} · {formatMoney(duplicate.amount)}
        </p>
      )}
      {row.original && (
        <p className={scan.warn}>
          {formatCurrency(row.original.amount, row.original.currency)} за курсом НБП {formatRate(row.original.rate)}:
          перевір, скільки списав банк.
        </p>
      )}
      {row.foreignCurrency && !row.original && (
        <p className={scan.warn}>Сума в {row.foreignCurrency}, курсу НБП немає: впиши, скільки списано в злотих.</p>
      )}
    </div>
  );
}
