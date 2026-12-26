import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
} from 'react';
import { formatMoneyWhole, type Grosze } from '../../../data/money';
import type { CharacterId, YearFacts, YearPart } from '../../../data/year';
import base from './base.module.css';

/** Pieces every theme's «Рік у грошах» is built from. */

/** For a slide that waits for the person (a curtain to open, ink to wipe off): tells the show it may go on. */
export const DoneContext = createContext<() => void>(() => {});
export const useDone = () => useContext(DoneContext);

export const stillness = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** CSS custom properties in a style prop. */
export const vars = (v: Record<`--${string}`, string | number>) => v as CSSProperties;

/** "1 покупка", "3 покупки", "12 покупок". */
export function plural(n: number, one: string, few: string, many: string): string {
  const last = n % 10;
  const teen = n % 100 >= 11 && n % 100 <= 14;
  return `${n} ${!teen && last === 1 ? one : !teen && last >= 2 && last <= 4 ? few : many}`;
}

/** 0 to 1 over `ms` after `delay`, easing out. */
export function useProgress(ms: number, delay = 0, run = true): number {
  const [p, setP] = useState(() => (stillness() ? 1 : 0));
  useEffect(() => {
    if (!run || stillness()) return;
    let frame = 0;
    const start = performance.now() + delay;
    const tick = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / ms));
      setP(1 - (1 - t) ** 4);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [ms, delay, run]);
  return p;
}

/** A sum that runs up to its value. Screen readers get the value itself. */
export function Money({ value, delay = 0, ms = 1600 }: { value: Grosze; delay?: number; ms?: number }) {
  const p = useProgress(ms, delay);
  // Whole złoty at every step, so the digits don't flicker with grosze.
  const now = p === 1 ? value : Math.round((value * p) / 100) * 100;
  return (
    <>
      <span aria-hidden="true">{formatMoneyWhole(now)}</span>
      <span className="visually-hidden" style={HIDDEN}>
        {formatMoneyWhole(value)}
      </span>
    </>
  );
}
const HIDDEN: CSSProperties = { position: 'absolute', width: 1, height: 1, overflow: 'hidden', clipPath: 'inset(50%)' };

/** A steady "random" number from 0 to 1 for the n-th piece of decor. */
export function noise(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/** A font size (in % of the stage's width) that keeps a name of any length within `lines`. */
export const fit = (text: string, max: number, width = 150, lines = 1, min = 6) =>
  `${Math.max(min, Math.min(max, (width * lines) / Math.max(1, text.length))).toFixed(1)}cqw`;

/** The longest word of a name: what decides whether it fits on a narrow card. */
export const longest = (text: string) => text.split(/\s+/).reduce((a, w) => (w.length > a.length ? w : a), '');

/**
 * Something to wipe off with a finger: `paint` draws the cover once, and
 * `onClear` is called when enough of it is gone. Enter or a click by
 * keyboard clears it at once.
 */
export function Scratch({
  className,
  label,
  paint,
  onClear,
}: {
  className: string;
  label: string;
  paint: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
  onClear: () => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [gone, setGone] = useState(false);
  const last = useRef<{ x: number; y: number } | null>(null);
  const strokes = useRef(0);

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const scale = Math.min(2, devicePixelRatio);
    c.width = c.offsetWidth * scale;
    c.height = c.offsetHeight * scale;
    paint(c.getContext('2d')!, c.width, c.height);
    // Painted once, for the size it opened with.
  }, []);

  function clear() {
    if (gone) return;
    setGone(true);
    onClear();
  }

  function wipe(e: PointerEvent<HTMLCanvasElement>) {
    const c = e.currentTarget;
    const ctx = c.getContext('2d');
    if (!ctx || gone || (e.pointerType === 'mouse' && e.buttons === 0)) return;
    const box = c.getBoundingClientRect();
    const x = ((e.clientX - box.left) / box.width) * c.width;
    const y = ((e.clientY - box.top) / box.height) * c.height;
    ctx.globalCompositeOperation = 'destination-out';
    // Whatever the cover was last painted with, a wipe takes all of it.
    ctx.strokeStyle = '#000';
    ctx.lineCap = 'round';
    ctx.lineWidth = c.width * 0.17;
    ctx.beginPath();
    ctx.moveTo(last.current?.x ?? x, last.current?.y ?? y);
    ctx.lineTo(x + 0.1, y);
    ctx.stroke();
    last.current = { x, y };
    if (++strokes.current % 8) return;
    // Every sixteenth pixel each way is enough to tell how much is left.
    const { data } = ctx.getImageData(0, 0, c.width, c.height);
    let left = 0;
    let all = 0;
    for (let py = 0; py < c.height; py += 16)
      for (let px = 0; px < c.width; px += 16) {
        all++;
        if (data[(py * c.width + px) * 4 + 3] > 60) left++;
      }
    if (left / all < 0.45) clear();
  }

  return (
    <canvas
      ref={ref}
      className={className}
      data-own
      data-gone={gone}
      role="button"
      tabIndex={gone ? -1 : 0}
      aria-label={label}
      onKeyDown={(e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();
        e.stopPropagation();
        clear();
      }}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        last.current = null;
        wipe(e);
      }}
      onPointerMove={wipe}
    />
  );
}

/** Words for whose year it is: hers, his, or the two's together. */
export const say = (f: YearFacts, her: string, his: string, us: string) =>
  f.ledger === 'her' ? her : f.ledger === 'his' ? his : us;

export const PER: Record<string, string> = { kg: 'кг', l: 'л', pcs: 'шт' };
export const WEEKDAYS = ['понеділок', 'вівторок', 'середа', 'четвер', "п'ятниця", 'субота', 'неділя'];

/** The year's character: its name for her, him or both, and why. */
export function characterOf(f: YearFacts): { name: string; why: string } {
  const all: Record<CharacterId, [her: string, his: string, us: string, why: string]> = {
    keeper: [
      'Хранителька скарбів',
      'Хранитель скарбів',
      'Хранителі скарбів',
      f.income ? `Від доходу лишилося ${Math.round(((f.income - f.spent) / f.income) * 100)}%` : '',
    ],
    quiet: [
      'Господиня тиші',
      'Господар тиші',
      'Господарі тиші',
      `${plural(f.quiet?.days ?? 0, 'день', 'дні', 'днів')} без жодної витрати`,
    ],
    loyal: [
      'Вірне серце',
      'Вірне серце',
      'Вірні серця',
      `${f.categories[0].name}: ${f.categories[0].share}% усіх витрат`,
    ],
    weekend: ['Зірка вихідних', 'Зірка вихідних', 'Зірки вихідних', 'Найбільше витрат припало на вихідні'],
    devoted: [
      'Кохання магазину',
      'Кохання магазину',
      'Кохання магазину',
      `${f.stores[0]?.name ?? ''}: ${plural(f.stores[0]?.visits ?? 0, 'візит', 'візити', 'візитів')}`,
    ],
    collector: [
      'Колекціонерка дрібниць',
      'Колекціонер дрібниць',
      'Колекціонери дрібниць',
      `${plural(f.count, 'покупка', 'покупки', 'покупок')} за рік`,
    ],
    balance: ['Майстриня рівноваги', 'Майстер рівноваги', 'Майстри рівноваги', 'Жодних крайнощів за цілий рік'],
  };
  const [her, his, us, why] = all[f.character];
  return { name: say(f, her, his, us), why };
}

/** The three largest Categories to guess the first from: always in the same order for a year, never simply largest first. */
export function useGuess(f: YearFacts) {
  const done = useDone();
  const [picked, setPicked] = useState<number | null>(null);
  const [a, b, c] = f.categories;
  const cards: YearPart[] = (f.year + a.name.length) % 2 ? [b, a, c] : [c, b, a];
  return {
    cards,
    top: a,
    picked,
    right: picked !== null && cards[picked] === a,
    pick: (k: number) => {
      if (picked !== null) return;
      setPicked(k);
      done();
    },
  };
}

/** A month of the year to look at, the dearest at first. */
export function useMonth(f: YearFacts) {
  const max = Math.max(1, ...f.months.map((m) => m.spent ?? 0));
  const [at, setAt] = useState(() => f.months.findIndex((m) => m.spent === max));
  const m = f.months[at];
  const mark =
    m.month === f.dearest?.month ? 'найдорожчий' : m.month === f.cheapest?.month ? 'найощадніший' : 'витрачено';
  return { max, at, setAt, m, mark };
}

/** Pieces flying out from the middle of whatever holds them. */
export function Burst({ n, reach = 60, children }: { n: number; reach?: number; children: (k: number) => ReactNode }) {
  return (
    <div aria-hidden="true" className={base.burst}>
      {Array.from({ length: n }, (_, k) => (
        <span
          key={k}
          style={vars({
            '--a': `${(k / n) * 360 + noise(k) * 24}deg`,
            '--r': `${reach * (0.55 + noise(k + 9) * 0.6)}cqw`,
            '--t': `${noise(k + 4) * 720 - 360}deg`,
          })}
        >
          {children(k)}
        </span>
      ))}
    </div>
  );
}

export interface Ball {
  key: string;
  /** Radius, as a share of the box's width. */
  r: number;
  node: ReactNode;
  label?: string;
}

/** Round things that fall into the box, push each other apart, and can be thrown with a finger. */
export function Balls({
  balls,
  className = '',
  lift = false,
}: {
  balls: readonly Ball[];
  className?: string;
  lift?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const g = (lift ? -1 : 1) * h * 1.7;
    const items = [...el.children] as HTMLElement[];
    const b = balls.map((x, k) => ({
      r: x.r * w,
      x: w * (0.2 + noise(k + 31) * 0.6),
      y: lift ? h + x.r * w * (1 + k * 1.3) : -x.r * w * (1 + k * 1.6),
      vx: (noise(k + 12) - 0.5) * w * 0.4,
      vy: 0,
      held: false,
    }));
    const place = () =>
      b.forEach(
        (o, k) =>
          (items[k].style.transform =
            `translate(${o.x - o.r}px, ${o.y - o.r}px) rotate(${Math.sin((o.x - w / 2) / o.r) * 15}deg)`),
      );
    const step = (dt: number) => {
      for (const o of b) {
        if (o.held) continue;
        o.vy += g * dt;
        o.x += o.vx * dt;
        o.y += o.vy * dt;
        if (o.x < o.r || o.x > w - o.r) {
          o.x = Math.min(w - o.r, Math.max(o.r, o.x));
          o.vx *= -0.55;
        }
        const floor = lift ? o.r : h - o.r;
        if (lift ? o.y < floor : o.y > floor) {
          o.y = floor;
          o.vy *= Math.abs(o.vy) < h * 0.08 ? 0 : -0.42;
          o.vx *= 0.96;
        }
      }
      for (let i = 0; i < b.length; i++)
        for (let j = i + 1; j < b.length; j++) {
          const [p, q] = [b[i], b[j]];
          const dx = q.x - p.x;
          const dy = q.y - p.y;
          const d = Math.hypot(dx, dy) || 1;
          const over = p.r + q.r - d;
          if (over <= 0) continue;
          const [nx, ny] = [dx / d, dy / d];
          const mp = p.held ? 0 : q.held ? 1 : (q.r * q.r) / (p.r * p.r + q.r * q.r);
          p.x -= nx * over * mp;
          p.y -= ny * over * mp;
          q.x += nx * over * (1 - mp);
          q.y += ny * over * (1 - mp);
          const push = (q.vx - p.vx) * nx + (q.vy - p.vy) * ny;
          if (push < 0) {
            p.vx += push * nx * 1.3 * mp;
            p.vy += push * ny * 1.3 * mp;
            q.vx -= push * nx * 1.3 * (1 - mp);
            q.vy -= push * ny * 1.3 * (1 - mp);
          }
        }
    };
    if (stillness()) {
      for (let k = 0; k < 900; k++) step(1 / 120);
      place();
      return;
    }
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      // Small even steps: nothing passes through anything after a slow frame.
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      for (let k = 0; k < 4; k++) step(dt / 4);
      place();
      frame = requestAnimationFrame(tick);
    };
    place();
    frame = requestAnimationFrame(tick);

    let grabbed = -1;
    let was = { x: 0, y: 0, t: 0 };
    const at = (e: globalThis.PointerEvent) => {
      const r = el.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top, t: performance.now() };
    };
    const down = (e: globalThis.PointerEvent) => {
      grabbed = items.findIndex((x) => x.contains(e.target as Node));
      if (grabbed < 0) return;
      el.setPointerCapture(e.pointerId);
      b[grabbed].held = true;
      was = at(e);
    };
    const move = (e: globalThis.PointerEvent) => {
      if (grabbed < 0) return;
      const p = at(e);
      const o = b[grabbed];
      const dt = Math.max(8, p.t - was.t) / 1000;
      o.vx = (p.x - was.x) / dt;
      o.vy = (p.y - was.y) / dt;
      o.x = Math.min(w - o.r, Math.max(o.r, o.x + p.x - was.x));
      o.y = Math.min(h - o.r, o.y + p.y - was.y);
      was = p;
    };
    const up = () => {
      if (grabbed >= 0) b[grabbed].held = false;
      grabbed = -1;
    };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
    };
    // Dropped once, when the slide opens.
  }, []);
  return (
    <div ref={box} className={`${base.balls} ${className}`} data-own>
      {balls.map((x) => (
        <div key={x.key} style={{ width: `${x.r * 200}%` }}>
          {x.node}
        </div>
      ))}
    </div>
  );
}

/** Press and hold until it is done: `p` runs from 0 to 1 and falls back when let go. */
export function useHold(ms: number, onDone: () => void) {
  const [p, setP] = useState(0);
  const down = useRef(false);
  const finished = useRef(false);
  useEffect(() => {
    let frame = 0;
    let last = performance.now();
    let value = 0;
    const tick = (now: number) => {
      const dt = now - last;
      last = now;
      if (!finished.current) {
        const next = Math.min(1, Math.max(0, value + (down.current ? dt / ms : -dt / (ms * 0.6))));
        if (next !== value) setP((value = next));
        if (value === 1) {
          finished.current = true;
          onDone();
        }
        frame = requestAnimationFrame(tick);
      }
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
    // `onDone` is called once, with what the slide had when it opened.
  }, []);
  const set = (v: boolean) => () => {
    down.current = v;
  };
  return {
    p,
    hold: {
      'data-own': true,
      onPointerDown: set(true),
      onPointerUp: set(false),
      onPointerCancel: set(false),
      onPointerLeave: set(false),
      // By keyboard, or a click made for the person: at once.
      onClick: (e: { detail: number }) => {
        if (e.detail !== 0 || finished.current) return;
        finished.current = true;
        setP(1);
        onDone();
      },
    },
  };
}
