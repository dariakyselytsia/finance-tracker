import { useEffect, useRef, useState, type ComponentType, type PointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { slidesOf, type SlideId, type YearFacts } from '../../../data/year';
import { useModal } from '../../../hooks/useModal';
import { SHEET_LAYER } from '../Backdrop';
import { DoneContext, stillness } from './kit';
import styles from './YearShow.module.css';

export type SlideProps = { f: YearFacts; onAgain: () => void; onClose: () => void };

/** How one theme tells the year: its slides, the way from one to the next, and what lies around and over them. */
export interface YearSkin {
  className: string;
  slides: Record<SlideId, ComponentType<SlideProps>>;
  /** Seconds each slide stays; 0 stays until the person goes on. */
  seconds?: Partial<Record<SlideId, number>>;
  /** Slides that wait for the person to do something first. */
  waits: readonly SlideId[];
  /** The name of the transition into a slide, for the skin's CSS. */
  enter: (to: SlideId) => string;
  /** How long a transition takes. */
  enterMs: number;
  /** Behind the stage and over the slides, there all through; `at` runs from 0 to 1. */
  Backdrop?: ComponentType<{ id: SlideId; at: number }>;
  Overlay?: ComponentType<{ id: SlideId; at: number }>;
}

const SECONDS = 9;
const HOLD_MS = 260;
const SWIPE_PX = 45;
/** A finger still wiping when the secret is out isn't swiping away yet. */
const CALM_MS = 1300;

/**
 * The show: full screen, one slide at a time. A tap on the right goes on, on
 * the left back, holding pauses, a swipe or the arrow keys go either way.
 * It moves on by itself, too, except where it waits for the person.
 * Whatever has `data-own` keeps its touches to itself.
 */
export function YearShow({ facts: f, skin, onClose }: { facts: YearFacts; skin: YearSkin; onClose: () => void }) {
  const slides = slidesOf(f);
  const [i, setI] = useState(0);
  // The slide on its way out, kept until the transition ends.
  const [from, setFrom] = useState<{ i: number; back: boolean } | null>(null);
  // Bumped by «Спочатку», so the first slide starts afresh.
  const [round, setRound] = useState(0);
  const [held, setHeld] = useState(false);
  const [done, setDone] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const press = useRef<{ x: number; y: number; at: number } | null>(null);
  const doneAt = useRef(-Infinity);
  useModal(onClose);

  const id = slides[i];
  const waiting = skin.waits.includes(id) && !done;
  const seconds = skin.seconds?.[id] ?? (id === 'finale' ? 0 : SECONDS);
  // Nothing moves on by itself for someone who asked for less motion.
  const timed = seconds > 0 && !stillness();

  function go(to: number) {
    if (to < 0 || to >= slides.length || to === i) return;
    setFrom({ i, back: to < i });
    setI(to);
    setDone(false);
  }

  useEffect(() => {
    if (!from) return;
    const t = setTimeout(() => setFrom(null), skin.enterMs);
    return () => clearTimeout(t);
  }, [from, skin.enterMs]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') go(i + 1);
      else if (e.key === 'ArrowLeft') go(i - 1);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  useEffect(() => stage.current?.focus(), []);

  function onDown(e: PointerEvent) {
    if ((e.target as Element).closest('[data-own]')) return;
    press.current = { x: e.clientX, y: e.clientY, at: performance.now() };
    setHeld(true);
  }
  function onUp(e: PointerEvent) {
    const p = press.current;
    press.current = null;
    setHeld(false);
    if (!p) return;
    if (p.at - doneAt.current < CALM_MS) {
      // Still at it: wait for a pause.
      doneAt.current = performance.now();
      return;
    }
    const dx = e.clientX - p.x;
    if (Math.abs(dx) > SWIPE_PX && Math.abs(dx) > Math.abs(e.clientY - p.y)) {
      go(i + (dx < 0 ? 1 : -1));
      return;
    }
    // On a slide that waits, a tap beside the thing to touch doesn't skip it; a swipe or → does.
    if (waiting || performance.now() - p.at > HOLD_MS) return;
    const box = e.currentTarget.getBoundingClientRect();
    go(i + (e.clientX - box.left < box.width * 0.3 ? -1 : 1));
  }
  /** Decor with a depth leans after the pointer. */
  function onMove(e: PointerEvent<HTMLDivElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty('--px', String((e.clientX - box.left) / box.width - 0.5));
    e.currentTarget.style.setProperty('--py', String((e.clientY - box.top) / box.height - 0.5));
  }

  const finish = () => {
    doneAt.current = performance.now();
    setDone(true);
  };

  const again = () => {
    setRound((r) => r + 1);
    setFrom(null);
    setI(0);
    setDone(false);
  };
  const layers = from ? [from.i, i] : [i];
  const { Backdrop, Overlay } = skin;

  return createPortal(
    <div className={`${styles.show} ${skin.className}`}>
      {Backdrop && <Backdrop id={id} at={i / (slides.length - 1)} />}
      <div
        ref={stage}
        className={styles.stage}
        role="dialog"
        // Not a sheet: the themes' looks for those pass it by.
        data-show
        aria-modal="true"
        aria-label={`Рік у грошах, ${f.year}`}
        tabIndex={-1}
        data-held={held}
        data-back={from?.back ?? false}
        data-enter={from ? skin.enter(slides[from.back ? from.i : i]) : undefined}
        onPointerDown={onDown}
        onPointerUp={onUp}
        onPointerCancel={() => {
          press.current = null;
          setHeld(false);
        }}
        onPointerMove={onMove}
        onContextMenu={(e) => e.preventDefault()}
      >
        {layers.map((n) => {
          const Slide = skin.slides[slides[n]];
          const leaving = from !== null && n === from.i;
          return (
            <section
              key={`${round}/${slides[n]}`}
              className={styles.slide}
              data-slide={slides[n]}
              data-state={leaving ? 'out' : from ? 'in' : 'on'}
              aria-hidden={leaving}
              aria-roledescription="слайд"
              aria-label={`${n + 1} з ${slides.length}`}
            >
              <DoneContext.Provider value={leaving ? () => {} : finish}>
                <Slide f={f} onAgain={again} onClose={onClose} />
              </DoneContext.Provider>
            </section>
          );
        })}
        {Overlay && <Overlay id={id} at={i / (slides.length - 1)} />}

        <div className={styles.bars} data-part="bars" aria-hidden="true">
          {slides.map((s, n) => (
            <i key={s} data-past={n < i}>
              {n === i && (
                <b
                  key={`${round}/${s}/${done}`}
                  data-run={timed && !waiting}
                  style={{ animationDuration: `${seconds}s` }}
                  onAnimationEnd={() => go(i + 1)}
                />
              )}
            </i>
          ))}
        </div>
        <button
          type="button"
          data-own
          data-part="close"
          className={styles.close}
          aria-label="Закрити"
          onClick={onClose}
        >
          ×
        </button>
        {i < slides.length - 1 && (
          <button
            type="button"
            data-own
            data-part="next"
            className={styles.next}
            aria-label="Наступний слайд"
            onClick={() => go(i + 1)}
          >
            →
          </button>
        )}
      </div>
    </div>,
    document.getElementById(SHEET_LAYER) ?? document.body,
  );
}
