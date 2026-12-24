import { useEffect, useRef, useState } from 'react';
import type { FirebaseApp } from 'firebase/app';
import type { Firestore } from 'firebase/firestore';
import { categoriesOf, type Category } from '../../data/categories';
import { isIsoDate } from '../../data/dates';
import { prepareImage, type PreparedImage } from '../../data/image';
import { amountInputValue, formatPln, parseAmount } from '../../data/money';
import {
  emptyLine,
  linesTotal,
  commonWhose,
  moveLine,
  setAllWhose,
  priceLooksWrong,
  receiptDeposits,
  receiptExpenses,
  setDeposit,
  STORE_MAX,
  type ReceiptDraft,
  type ReceiptLineDraft,
} from '../../data/receipts';
import { saveReceipt } from '../../data/receiptStore';
import { fromWhose, receiptOwed, whoseOf, WHOSE, type Whose } from '../../data/split';
import type { LedgerId, Person } from '../../data/types';
import { useModal } from '../../hooks/useModal';
import { PERSON_MARK } from './people';
import { whoseLabel } from './TransactionSheet';
import { useOnline } from '../../hooks/useOnline';
import app from './App.module.css';
import styles from './Sheet.module.css';
import own from './ScanSheet.module.css';
import { Backdrop } from './Backdrop';
import { MeasureField } from './MeasureField';

interface Props {
  firebaseApp: FirebaseApp;
  db: Firestore;
  who: Person;
  categories: Category[];
  /** The Ledger the Receipt goes to by default. */
  startLedger: LedgerId;
  onSaved: (date: string) => void;
  onClose: () => void;
  onError: (message: string) => void;
}

type Step =
  | { name: 'pick' }
  | { name: 'reading'; image: PreparedImage }
  | { name: 'failed'; image: PreparedImage | null; message: string }
  | { name: 'review'; image: PreparedImage; draft: ReceiptDraft };

function errorMessage(err: unknown): string {
  const text = err instanceof Error ? err.message : String(err);
  if (/quota|429|RESOURCE_EXHAUSTED/i.test(text)) {
    return 'Безкоштовний ліміт Gemini на зараз вичерпано. Спробуй трохи пізніше.';
  }
  if (/network|fetch|offline/i.test(text)) return 'Немає зв’язку з Gemini. Перевір інтернет.';
  return `Не вдалося прочитати чек: ${text}`;
}

/** Scan a Receipt, review what Gemini read, then save it as Expenses. */
export function ScanSheet({ firebaseApp, db, who, categories, startLedger, onSaved, onClose, onError }: Props) {
  const [ledger, setLedger] = useState<LedgerId>(startLedger);
  const [step, setStep] = useState<Step>({ name: 'pick' });
  const online = useOnline();
  const fileInput = useRef<HTMLInputElement>(null);
  useModal(onClose);

  // Free the photo preview when the sheet closes or the photo changes.
  const previewUrl = step.name === 'pick' ? null : step.image?.previewUrl;
  useEffect(
    () => () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    },
    [previewUrl],
  );

  async function read(image: PreparedImage) {
    setStep({ name: 'reading', image });
    try {
      const { scanReceipt } = await import('../../data/receiptScan');
      const draft = await scanReceipt(firebaseApp, image, ledger, categories);
      setStep({ name: 'review', image, draft });
    } catch (err) {
      setStep({ name: 'failed', image, message: errorMessage(err) });
    }
  }

  async function onFile(file: File | undefined) {
    if (!file) return;
    try {
      await read(await prepareImage(file));
    } catch (err) {
      setStep({
        name: 'failed',
        image: null,
        message: `Не вдалося відкрити фото: ${err instanceof Error ? err.message : String(err)}`,
      });
    }
  }

  function save(draft: ReceiptDraft) {
    saveReceipt(db, who, draft).catch((err: unknown) =>
      onError(`Не вдалося зберегти Чек: ${err instanceof Error ? err.message : String(err)}`),
    );
    onSaved(draft.date);
  }

  return (
    <Backdrop onClose={onClose}>
      <div
        className={`${app.card} ${styles.sheet} ${own.sheet}`}
        data-ledger={ledger}
        role="dialog"
        aria-modal="true"
        aria-label="Скан Чека"
        onClick={(e) => e.stopPropagation()}
      >
        <div className={styles.form}>
          <div className={styles.head}>
            <h2 className={own.title}>Скан Чека</h2>
            <button type="button" className={styles.close} aria-label="Закрити" onClick={onClose}>
              ×
            </button>
          </div>

          <input
            ref={fileInput}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              void onFile(e.target.files?.[0]);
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
                <p className={own.hint}>Окремі позиції потім можна перенести в інший Журнал.</p>
              </fieldset>

              {online ? (
                <button
                  type="button"
                  className={`${app.buttonPrimary} ${own.big}`}
                  onClick={() => fileInput.current?.click()}
                >
                  📷 Сфотографувати або обрати фото
                </button>
              ) : (
                <p className={styles.problem}>Без інтернету скан недоступний: чек читає Gemini онлайн.</p>
              )}
            </>
          )}

          {step.name === 'reading' && (
            <div className={own.reading}>
              <img src={step.image.previewUrl} alt="" className={own.thumb} />
              <p className={own.readingText}>Читаю чек…</p>
            </div>
          )}

          {step.name === 'failed' && (
            <>
              <p className={styles.problem}>{step.message}</p>
              <div className={styles.actions}>
                <button type="button" className={app.button} onClick={() => fileInput.current?.click()}>
                  Інше фото
                </button>
                {step.image && (
                  <button
                    type="button"
                    className={`${app.buttonPrimary} ${styles.save}`}
                    onClick={() => step.image && void read(step.image)}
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
              image={step.image}
              initial={step.draft}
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
  /** The photo just scanned; none when editing a saved Receipt. */
  image?: PreparedImage;
  initial: ReceiptDraft;
  onSave: (draft: ReceiptDraft) => void;
  /** After a scan: take another photo. */
  onRetake?: () => void;
  /** For a saved Receipt: delete it with everything made from it. */
  onDelete?: () => void;
}

/** Review and edit a Receipt's lines: after a scan, or later for a saved Receipt. */
export function Review({ who, categories, image, initial, onSave, onRetake, onDelete }: ReviewProps) {
  const [draft, setDraft] = useState(initial);
  const [totalText, setTotalText] = useState(amountInputValue(initial.total || 0));
  const [badLines, setBadLines] = useState<ReadonlySet<string>>(new Set());

  const sum = linesTotal(draft.lines);
  const receiptTotal = parseAmount(totalText);
  const diff = receiptTotal === null ? null : receiptTotal - sum;
  const expenses = receiptExpenses(draft.lines);
  const deposits = receiptDeposits(draft.lines);
  const owed = receiptOwed(draft.lines);
  const nameOf = (l: LedgerId, id: string) => categories.find((c) => c.ledger === l && c.id === id)?.name ?? '?';
  const canSave =
    expenses.length + deposits.length > 0 && badLines.size === 0 && isIsoDate(draft.date) && receiptTotal !== null;

  const setLine = (key: string, change: (l: ReceiptLineDraft) => ReceiptLineDraft) =>
    setDraft((d) => ({ ...d, lines: d.lines.map((l) => (l.key === key ? change(l) : l)) }));

  const markBad = (key: string, bad: boolean) =>
    setBadLines((s) => {
      const next = new Set(s);
      if (bad) next.add(key);
      else next.delete(key);
      return next;
    });

  return (
    <>
      {image && (
        <details className={own.photo}>
          <summary>Фото чека</summary>
          <img src={image.previewUrl} alt="Фото чека" />
        </details>
      )}

      <div className={styles.row}>
        <label className={`${styles.field} ${styles.grow}`}>
          <span className={styles.label}>Магазин</span>
          <input
            className={styles.input}
            value={draft.store}
            maxLength={STORE_MAX}
            onChange={(e) => setDraft({ ...draft, store: e.target.value })}
          />
        </label>
        <label className={styles.field}>
          <span className={styles.label}>Дата</span>
          <input
            type="date"
            className={styles.input}
            value={draft.date}
            onChange={(e) => setDraft({ ...draft, date: e.target.value })}
          />
        </label>
      </div>

      <div className={own.lines}>
        <span className={styles.label}>Позиції ({draft.lines.length})</span>
        {draft.lines.length > 1 && (
          <AllWhose
            who={who}
            current={commonWhose(draft.lines)}
            onPick={(w) => setDraft((d) => ({ ...d, lines: setAllWhose(d.lines, w, who, categories) }))}
          />
        )}
        {draft.lines.map((l) => (
          <LineEditor
            key={l.key}
            who={who}
            line={l}
            categories={categories}
            onChange={(change) => setLine(l.key, change)}
            onValid={(ok) => markBad(l.key, !ok)}
            onRemove={() => {
              markBad(l.key, false);
              setDraft((d) => ({ ...d, lines: d.lines.filter((x) => x.key !== l.key) }));
            }}
          />
        ))}
        <button
          type="button"
          className={own.addLine}
          onClick={() => setDraft((d) => ({ ...d, lines: [...d.lines, emptyLine(d.lines[0]?.ledger ?? who)] }))}
        >
          + позиція
        </button>
      </div>

      <div className={own.check} data-ok={diff === 0}>
        <label className={own.sumaField}>
          <span>Разом до сплати</span>
          <span className={own.inline}>
            <input
              className={`${styles.input} ${own.money}`}
              value={totalText}
              inputMode="decimal"
              onChange={(e) => setTotalText(e.target.value)}
            />
            zł
          </span>
        </label>
        <span>Позиції разом: {formatPln(sum)}</span>
        {diff !== null && diff !== 0 && (
          <span className={own.diff}>
            Різниця {diff > 0 ? '+' : '−'}
            {formatPln(Math.abs(diff))}: перевір позиції або знижки
          </span>
        )}
        {diff === 0 && <span>✓ сходиться</span>}
      </div>

      {expenses.length + deposits.length > 0 && (
        <div className={own.preview}>
          <span className={styles.label}>Буде записано</span>
          <ul>
            {owed > 0 && (
              <li>
                <span>
                  Борг: {PERSON_MARK[who === 'her' ? 'his' : 'her']} {who === 'her' ? 'винен' : 'винна'}{' '}
                  {PERSON_MARK[who]}
                </span>
                <span className={own.money}>{formatPln(owed)}</span>
              </li>
            )}
            {deposits.map((d) => (
              <li key={`deposit/${d.ledger}`}>
                <span>
                  Кауція · чекає повернення
                  <span className={own.ledgerTag} data-ledger-tag={d.ledger === 'shared' ? 'shared' : 'mine'}>
                    {d.ledger === 'shared' ? 'спільний' : 'мій'}
                  </span>
                </span>
                <span className={own.money}>{formatPln(d.amount)}</span>
              </li>
            ))}
            {expenses.map((e) => (
              <li key={`${e.ledger}/${e.categoryId}`}>
                <span>
                  {nameOf(e.ledger, e.categoryId)}
                  <span className={own.ledgerTag} data-ledger-tag={e.ledger === 'shared' ? 'shared' : 'mine'}>
                    {e.ledger === 'shared' ? 'спільний' : 'мій'}
                  </span>
                </span>
                <span className={own.money}>{formatPln(e.amount)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className={styles.actions}>
        {onRetake && (
          <button type="button" className={app.button} onClick={onRetake}>
            Інше фото
          </button>
        )}
        {onDelete && (
          <button
            type="button"
            className={`${app.button} ${styles.delete}`}
            onClick={() => confirm('Видалити Чек разом з усіма його Витратами й Кауціями?') && onDelete()}
          >
            Видалити Чек
          </button>
        )}
        <button
          type="button"
          className={`${app.buttonPrimary} ${styles.save}`}
          disabled={!canSave}
          onClick={() => receiptTotal !== null && onSave({ ...draft, total: receiptTotal })}
        >
          Зберегти
        </button>
      </div>
    </>
  );
}

/** "Усі позиції: моя · спільна · 50/50 · на нього": one "Whose" for every line at once. */
function AllWhose({ who, current, onPick }: { who: Person; current: Whose | null; onPick: (w: Whose) => void }) {
  return (
    <div className={own.allWhose} role="group" aria-label="Чиї всі позиції">
      <span className={own.allWhoseLabel}>Усі позиції:</span>
      {WHOSE.map((w) => (
        <button
          key={w}
          type="button"
          className={`${styles.chip} ${own.allWhoseChip}`}
          aria-pressed={current === w}
          onClick={() => onPick(w)}
        >
          {whoseLabel(w, who)}
        </button>
      ))}
    </div>
  );
}

interface LineProps {
  who: Person;
  line: ReceiptLineDraft;
  categories: Category[];
  onChange: (change: (l: ReceiptLineDraft) => ReceiptLineDraft) => void;
  onValid: (ok: boolean) => void;
  onRemove: () => void;
}

function LineEditor({ who, line, categories, onChange, onValid, onRemove }: LineProps) {
  const [totalText, setTotalText] = useState(line.total ? amountInputValue(line.total) : '');
  const choices = categoriesOf(categories, line.ledger, 'expense').filter((c) => !c.archived);
  const suspicious = !line.deposit && priceLooksWrong(line);
  const num = (n: number) => n.toLocaleString('uk-UA', { maximumFractionDigits: 3 });

  return (
    <div className={own.line} data-ledger={line.ledger} data-suspicious={suspicious}>
      <div className={own.lineTop}>
        <span className={own.raw}>{line.rawName || 'нова позиція'}</span>
        <button
          type="button"
          className={own.depositBtn}
          aria-pressed={line.deposit}
          title="Кауція за тару: не витрата, чекає повернення"
          onClick={() => onChange((l) => setDeposit(l, !l.deposit))}
        >
          кауція
        </button>
        <select
          className={own.ledgerBtn}
          value={whoseOf(line.ledger === 'shared', line.split)}
          aria-label="Чия позиція"
          title="Чия позиція: моя, спільна, навпіл або на іншого"
          onChange={(e) => {
            const { shared, split } = fromWhose(e.target.value as Whose);
            onChange((l) => ({ ...moveLine(l, shared ? 'shared' : who, categories), split }));
          }}
        >
          {/* A deposit is only mine or shared; it isn't split. */}
          {WHOSE.filter((w) => !line.deposit || w === 'mine' || w === 'shared').map((w) => (
            <option key={w} value={w}>
              {whoseLabel(w, who)}
            </option>
          ))}
        </select>
        <button type="button" className={own.remove} aria-label="Прибрати позицію" onClick={onRemove}>
          ×
        </button>
      </div>
      <input
        className={`${styles.input} ${own.name}`}
        value={line.nameUk}
        placeholder="назва"
        aria-label="Назва"
        onChange={(e) => {
          const v = e.target.value;
          onChange((l) => ({ ...l, nameUk: v }));
        }}
      />
      <div className={own.lineMain}>
        {line.deposit ? (
          <p className={own.depositNote}>Кауція: не витрата, з'явиться в «Кауціях» до повернення.</p>
        ) : (
          <select
            className={`${styles.input} ${own.select}`}
            value={line.categoryId}
            aria-label="Категорія"
            onChange={(e) => {
              const v = e.target.value;
              onChange((l) => ({ ...l, categoryId: v }));
            }}
          >
            {choices.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        )}
        <span className={own.inline}>
          <input
            className={`${styles.input} ${own.money}`}
            value={totalText}
            inputMode="decimal"
            aria-label="Сума"
            aria-invalid={parseAmount(totalText) === null}
            onChange={(e) => {
              const v = e.target.value;
              setTotalText(v);
              const g = parseAmount(v);
              onValid(g !== null);
              // Once the person sets the total, the printed unit price no longer decides.
              if (g !== null) onChange((l) => ({ ...l, total: g, unitPrice: null }));
            }}
          />
          zł
        </span>
      </div>
      {!line.deposit && (
        <MeasureField
          line={line}
          inPln
          // A new quantity means the printed unit price no longer checks the total.
          onChange={(m) => onChange((l) => ({ ...l, ...m, unitPrice: m.qty === l.qty ? l.unitPrice : null }))}
        />
      )}
      {suspicious && line.unitPrice !== null && (
        <p className={own.warn}>
          Перевір ціну: {num(line.qty)} × {formatPln(line.unitPrice)}
          {line.discount ? ` − ${formatPln(line.discount)}` : ''} ≠ {formatPln(line.total)}
        </p>
      )}
    </div>
  );
}
