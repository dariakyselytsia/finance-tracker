import { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Firestore } from 'firebase/firestore';
import { categoryName, type Category } from '../../../data/categories';
import { today, type IsoDate } from '../../../data/dates';
import { loadPricePoints } from '../../../data/priceStore';
import type { PricePoint } from '../../../data/prices';
import type { LedgerId, Person } from '../../../data/types';
import { yearFacts } from '../../../data/year';
import { useModal } from '../../../hooks/useModal';
import { useOverview } from '../../../hooks/useOverview';
import { SHEET_LAYER } from '../Backdrop';
import { ThemeContext } from '../ThemeChrome';
import type { ThemeId } from '../themes';
import type { YearSkin } from './YearShow';
import app from '../App.module.css';
import own from './YearEntry.module.css';

/** The year the Ledger offers over the holidays: from 20 December, and up to 15 January for the one just gone. */
export function festiveYear(now: IsoDate = today()): number | null {
  const [y, m, d] = now.split('-').map(Number);
  if (m === 12 && d >= 20) return y;
  if (m === 1 && d <= 15) return y - 1;
  return null;
}

/** Each theme tells the year its own way; only the one in use is loaded. */
const SKINS: Record<ThemeId, () => Promise<YearSkin>> = {
  classic: () => import('./classic/Classic').then((m) => m.classicYear),
  retro: () => import('./retro/Retro').then((m) => m.retroYear),
  matrix: () => import('./matrix/Matrix').then((m) => m.matrixYear),
  noir: () => import('./noir/Noir').then((m) => m.noirYear),
  plum: () => import('./plum/Plum').then((m) => m.plumYear),
  sand: () => import('./sand/Sand').then((m) => m.sandYear),
};

interface Props {
  db: Firestore;
  who: Person;
  ledger: LedgerId;
  year: number;
  categories: Category[];
}

/** "Рік у грошах 2026": a card that opens the show. */
export function YearEntry({ className = '', ...props }: Props & { className?: string }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <>
      <button
        type="button"
        className={`${app.card} ${own.entry} ${className}`}
        data-ledger={props.ledger}
        onClick={() => setOpen(true)}
      >
        <span className={own.year} aria-hidden="true">
          {props.year}
        </span>
        <span className={own.text}>
          <b>Рік у грошах {props.year}</b>
          <span>{props.ledger === 'shared' ? 'ваш рік на двох' : 'твій рік'}, слайд за слайдом</span>
        </span>
        <span className={own.play} aria-hidden="true">
          ▶
        </span>
      </button>
      {open && <YearGate {...props} onClose={close} />}
    </>
  );
}

/** Gathers the year's numbers and the theme's slides, then starts the show. */
function YearGate({ db, who, ledger, year, categories, onClose }: Props & { onClose: () => void }) {
  const theme = useContext(ThemeContext);
  const own_ = useOverview(db, ledger, `${year}-12`, false, categories);
  const shared = useOverview(db, 'shared', `${year}-12`, false, categories);
  const [points, setPoints] = useState<PricePoint[] | null>(null);
  const [show, setShow] = useState<{ skin: YearSkin; Show: typeof import('./YearShow').YearShow } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    // Without prices the year still has everything but its products.
    loadPricePoints(db, who).then(
      (p) => live && setPoints(p),
      () => live && setPoints([]),
    );
    Promise.all([SKINS[theme](), import('./YearShow')]).then(
      ([skin, m]) => live && setShow({ skin, Show: m.YearShow }),
      () => live && setProblem('Не вдалося завантажити показ. Перевір інтернет.'),
    );
    return () => {
      live = false;
    };
    // The show keeps the theme it was opened in.
  }, [db, who]);

  const ready = own_.status === 'ready' && shared.status === 'ready' && points !== null;
  // Worked out once: a change coming in meanwhile mustn't shuffle the slides.
  const facts = useMemo(() => {
    if (own_.status !== 'ready' || shared.status !== 'ready' || !points) return null;
    // What was earned, without Debts paid back: spending here leaves those out too.
    const income = own_.summaries
      .filter((s) => s.month.startsWith(`${year}-`))
      .reduce((a, s) => a + s.income - s.debtsIn, 0);
    return yearFacts(ledger, year, today(), income, own_.txs, shared.txs, shared.debts, points, (l, id) =>
      categoryName(categories, l, id),
    );
  }, [ready]);

  const failed =
    problem ??
    (own_.status === 'error' ? own_.message : shared.status === 'error' ? shared.message : null) ??
    (ready && !facts ? `За ${year} рік ще немає витрат.` : null);

  if (facts && show) return <show.Show facts={facts} skin={show.skin} onClose={onClose} />;
  return <Waiting message={failed} onClose={onClose} />;
}

function Waiting({ message, onClose }: { message: string | null; onClose: () => void }) {
  useModal(onClose);
  return createPortal(
    <div className={own.waiting} role="dialog" aria-modal="true" aria-label="Рік у грошах" data-show onClick={onClose}>
      <span aria-hidden="true">✦</span>
      <p role="status">{message ?? 'Гортаю твій рік…'}</p>
      <button type="button" className={app.button} onClick={onClose}>
        Закрити
      </button>
    </div>,
    document.getElementById(SHEET_LAYER) ?? document.body,
  );
}
