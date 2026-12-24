import { useCallback, useState } from 'react';
import type { FirebaseApp } from 'firebase/app';
import type { Firestore } from 'firebase/firestore';
import type { Category } from '../../data/categories';
import { addMonths, isIsoDate, monthOf, today, type IsoDate } from '../../data/dates';
import type { Person } from '../../data/types';
import { useModal } from '../../hooks/useModal';
import app from './App.module.css';
import styles from './Sheet.module.css';
import own from './ExportSheet.module.css';
import { Backdrop } from './Backdrop';
import { BankSheet } from './BankSheet';

interface Props {
  firebaseApp: FirebaseApp;
  db: Firestore;
  who: Person;
  categories: Category[];
  onClose: () => void;
}

type Period = 'month' | 'last' | 'year' | 'all' | 'own';
const PERIODS: { id: Period; label: string }[] = [
  { id: 'month', label: 'цей місяць' },
  { id: 'last', label: 'минулий' },
  { id: 'year', label: 'цей рік' },
  { id: 'all', label: 'усе' },
  { id: 'own', label: 'свій' },
];

type Format = 'xlsx' | 'csv';
/** The sheets, in the order exportSheets makes them. */
const TABLES = ['Транзакції', 'Продукти', 'Борги', 'Кауції'] as const;
const TABLE_FILES = ['transactions', 'products', 'debts', 'deposits'];

type Status = { busy: string } | { done: string } | { problem: string } | null;

function range(period: Period, from: string, to: string, now: IsoDate): [IsoDate | null, IsoDate | null] {
  const month = monthOf(now);
  if (period === 'month') return [`${month}-01`, now];
  if (period === 'last') {
    const last = addMonths(month, -1);
    return [`${last}-01`, lastDay(last)];
  }
  if (period === 'year') return [`${now.slice(0, 4)}-01-01`, now];
  if (period === 'own') return [isIsoDate(from) ? from : null, isIsoDate(to) ? to : null];
  return [null, null];
}

/** The last day of a month, "2026-11-30". */
function lastDay(month: string): IsoDate {
  const [y, m] = month.split('-').map(Number);
  return `${month}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`;
}

function download(bytes: BlobPart, type: string, name: string) {
  const url = URL.createObjectURL(new Blob([bytes], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

const failed = (what: string, err: unknown) => ({
  problem: `Не вдалося ${what}: ${err instanceof Error ? err.message : String(err)}`,
});

/** Export to Excel or CSV, a full backup, and import from a file. */
export function ExportSheet({ firebaseApp, db, who, categories, onClose }: Props) {
  const [period, setPeriod] = useState<Period>('month');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [format, setFormat] = useState<Format>('xlsx');
  const [table, setTable] = useState(0);
  const [status, setStatus] = useState<Status>(null);
  const [importing, setImporting] = useState(false);
  const closeImport = useCallback(() => setImporting(false), []);
  useModal(onClose);

  const now = today();
  const [start, end] = range(period, from, to, now);
  const label = start || end ? `${start ?? 'початок'}_${end ?? now}` : `all_${now}`;
  const busy = status !== null && 'busy' in status;

  async function exportFile() {
    setStatus({ busy: 'Збираю дані…' });
    try {
      const [{ loadExportData }, { exportSheets }] = await Promise.all([
        import('../../data/exportStore'),
        import('../../data/exportData'),
      ]);
      const sheets = exportSheets(await loadExportData(db, who), categories, start, end);
      if (format === 'xlsx') {
        const { writeXlsx } = await import('../../data/xlsx');
        download(
          writeXlsx(sheets) as BlobPart,
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          `finance_${label}.xlsx`,
        );
        setStatus({ done: `Готово: ${sheets[0].rows.length} Транзакцій, ${sheets[1].rows.length} продуктів.` });
      } else {
        const { toCsv } = await import('../../data/csv');
        const sheet = sheets[table];
        download(
          toCsv(
            sheet.columns.map((c) => c.header),
            sheet.rows,
          ),
          'text/csv;charset=utf-8',
          `finance_${TABLE_FILES[table]}_${label}.csv`,
        );
        setStatus({ done: `Готово: ${sheet.rows.length} рядків.` });
      }
    } catch (err) {
      setStatus(failed('експортувати', err));
    }
  }

  async function backup() {
    setStatus({ busy: 'Збираю все…' });
    try {
      const [{ loadExportData }, { backupJson }] = await Promise.all([
        import('../../data/exportStore'),
        import('../../data/exportData'),
      ]);
      const data = await loadExportData(db, who);
      download(backupJson(data, categories, who, new Date()), 'application/json', `finance_backup_${now}.json`);
      setStatus({
        done: `Копію збережено: ${data.transactions.length} Транзакцій, ${data.products.length} продуктів.`,
      });
    } catch (err) {
      setStatus(failed('зберегти копію', err));
    }
  }

  return (
    <>
      <Backdrop onClose={onClose}>
        <div
          className={`${app.card} ${styles.sheet}`}
          data-ledger={who}
          role="dialog"
          aria-modal="true"
          aria-label="Експорт і імпорт"
          onClick={(e) => e.stopPropagation()}
        >
          <div className={styles.form}>
            <div className={styles.head}>
              <h2 className={own.title}>Експорт і імпорт</h2>
              <button type="button" className={styles.close} aria-label="Закрити" onClick={onClose}>
                ×
              </button>
            </div>

            <section className={own.section} aria-label="Експорт">
              <h3 className={own.heading}>Експорт</h3>
              <fieldset className={styles.fieldset}>
                <legend className={styles.label}>За який час</legend>
                <div className={styles.chips} role="radiogroup" aria-label="Період">
                  {PERIODS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      role="radio"
                      aria-checked={period === p.id}
                      className={`${styles.chip} ${own.chip}`}
                      onClick={() => setPeriod(p.id)}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
                {period === 'own' && (
                  <div className={`${styles.row} ${own.dates}`}>
                    <label className={`${styles.field} ${styles.grow}`}>
                      <span className={styles.label}>з</span>
                      <input
                        type="date"
                        className={styles.input}
                        value={from}
                        max={to || now}
                        onChange={(e) => setFrom(e.target.value)}
                      />
                    </label>
                    <label className={`${styles.field} ${styles.grow}`}>
                      <span className={styles.label}>по</span>
                      <input
                        type="date"
                        className={styles.input}
                        value={to}
                        min={from || undefined}
                        max={now}
                        onChange={(e) => setTo(e.target.value)}
                      />
                    </label>
                  </div>
                )}
              </fieldset>

              <fieldset className={styles.fieldset}>
                <legend className={styles.label}>Формат</legend>
                <div className={styles.segmented} role="radiogroup" aria-label="Формат">
                  {(['xlsx', 'csv'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      role="radio"
                      aria-checked={format === f}
                      className={styles.segment}
                      onClick={() => setFormat(f)}
                    >
                      {f === 'xlsx' ? 'Excel' : 'CSV'}
                    </button>
                  ))}
                </div>
                {format === 'xlsx' ? (
                  <p className={own.hint}>Один файл, по аркушу на Транзакції, продукти, Борги й Кауції.</p>
                ) : (
                  <div className={`${styles.chips} ${own.tables}`} role="radiogroup" aria-label="Яка таблиця">
                    {TABLES.map((t, i) => (
                      <button
                        key={t}
                        type="button"
                        role="radio"
                        aria-checked={table === i}
                        className={`${styles.chip} ${own.chip}`}
                        onClick={() => setTable(i)}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                )}
              </fieldset>

              <button
                type="button"
                className={app.buttonPrimary}
                disabled={busy || (period === 'own' && !start && !end)}
                onClick={() => void exportFile()}
              >
                Завантажити {format === 'xlsx' ? '.xlsx' : '.csv'}
              </button>
              <p className={own.hint}>Лише те, що ти бачиш у застосунку: твоє і спільне.</p>
            </section>

            <section className={own.section} aria-label="Резервна копія">
              <h3 className={own.heading}>Резервна копія</h3>
              <p className={own.text}>
                Усе з усіх місяців одним файлом .json: Транзакції, Чеки з продуктами, Борги, Кауції, Категорії й Список
                покупок. Тримай її в надійному місці; Транзакції з неї можна імпортувати назад.
              </p>
              <button type="button" className={app.button} disabled={busy} onClick={() => void backup()}>
                Зберегти копію
              </button>
            </section>

            <section className={own.section} aria-label="Імпорт">
              <h3 className={own.heading}>Імпорт</h3>
              <p className={own.text}>
                Транзакції з Excel чи CSV, звідси або з іншого застосунку чи банку, або з резервної копії. Перед
                збереженням усе можна перевірити; що вже записано, буде позначено.
              </p>
              <button type="button" className={app.button} disabled={busy} onClick={() => setImporting(true)}>
                Імпортувати з файлу…
              </button>
            </section>

            {status && (
              <p
                className={'problem' in status ? styles.problem : own.status}
                role={'problem' in status ? 'alert' : 'status'}
              >
                {'busy' in status ? status.busy : 'done' in status ? status.done : status.problem}
              </p>
            )}
          </div>
        </div>
      </Backdrop>

      {importing && (
        <BankSheet
          firebaseApp={firebaseApp}
          db={db}
          who={who}
          categories={categories}
          startLedger={who}
          source="file"
          onSaved={() => {
            setImporting(false);
            setStatus({ done: 'Імпортовано: Транзакції вже в Журналі.' });
          }}
          onClose={closeImport}
          onError={(message) => setStatus({ problem: message })}
        />
      )}
    </>
  );
}
