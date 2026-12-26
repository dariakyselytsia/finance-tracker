import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react';
import { dateLabel, monthGenitive, monthLabel, monthOf, monthShort } from '../../../../data/dates';
import { formatMoney, formatMoneyWhole } from '../../../../data/money';
import type { CharacterId, YearFacts } from '../../../../data/year';
import { PERSON_MARK } from '../../people';
import cherries from '../../themes/noir/cherries.webp';
import starsArt from '../../themes/noir/stars.webp';
import swans from '../../themes/noir/swans.webp';
import { fit, longest, Money, noise, plural, Scratch, useDone, vars } from '../kit';
import type { SlideProps, YearSkin } from '../YearShow';
import butterfly from './art/butterfly.webp';
import cat from './art/cat.webp';
import chandelier from './art/chandelier.webp';
import dragonfly from './art/dragonfly.webp';
import eye0 from './art/eye-0.webp';
import eye1 from './art/eye-1.webp';
import eye2 from './art/eye-2.webp';
import eye3 from './art/eye-3.webp';
import kiss0 from './art/kiss-0.webp';
import kiss1 from './art/kiss-1.webp';
import kiss2 from './art/kiss-2.webp';
import lace from './art/lace.webp';
import lilyDots from './art/lily-dots.webp';
import lilySoft from './art/lily-soft.webp';
import moth from './art/moth.webp';
import ribbon from './art/ribbon.webp';
import rosary from './art/rosary.webp';
import starA from './art/star-a.webp';
import starB from './art/star-b.webp';
import s from './noir.module.css';

/** «Рік у грошах» in Noir: an old magazine of ink, lace and wine, where pages turn and pictures come up through the paper. */

const EYES = [eye0, eye1, eye2, eye3];
const KISSES = [kiss0, kiss1, kiss2];
const PER: Record<string, string> = { kg: 'кг', l: 'л', pcs: 'шт' };
const WEEKDAYS = ['понеділок', 'вівторок', 'середа', 'четвер', "п'ятниця", 'субота', 'неділя'];

/** Words for whose year it is: hers, his, or the two's together. */
const say = (f: YearFacts, her: string, his: string, us: string) =>
  f.ledger === 'her' ? her : f.ledger === 'his' ? his : us;

/** An ink picture in any colour. */
function Ink({ src, className = '', style }: { src: string; className?: string; style?: CSSProperties }) {
  return (
    <i
      aria-hidden="true"
      className={`${s.ink} ${className}`}
      style={{ ...vars({ '--src': `url("${src}")` }), ...style }}
    />
  );
}

/** An insect whose two halves beat like wings. */
function Winged({ src, className = '', style }: { src: string; className?: string; style?: CSSProperties }) {
  return (
    <span
      aria-hidden="true"
      className={`${s.winged} ${className}`}
      style={{ ...vars({ '--src': `url("${src}")` }), ...style }}
    >
      <i />
      <i />
    </span>
  );
}

/** Small stars that twinkle here and there; `seed` puts them elsewhere on each slide. */
function Stars({ n = 9, seed = 0 }: { n?: number; seed?: number }) {
  return (
    <div aria-hidden="true" className={s.stars}>
      {Array.from({ length: n }, (_, k) => (
        <Ink
          key={k}
          src={k % 2 ? starA : starB}
          style={{
            left: `${noise(seed + k) * 92}%`,
            top: `${10 + noise(seed + k + 50) * 84}%`,
            width: `${3 + noise(seed + k + 99) * 6}cqw`,
            animationDelay: `${noise(seed + k + 7) * -4}s`,
          }}
        />
      ))}
    </div>
  );
}

const Kicker = ({ children }: { children: ReactNode }) => <p className={s.kicker}>{children}</p>;

/** An eye at one of four openings, 0 shut to 3 wide. */
function Eye({ open, className = '' }: { open: number; className?: string }) {
  return (
    <span aria-hidden="true" className={`${s.eye} ${className}`}>
      {EYES.map((src, k) => (
        <Ink key={k} src={src} style={{ opacity: k === open ? 1 : 0 }} />
      ))}
    </span>
  );
}

function Cover({ f }: SlideProps) {
  const done = useDone();
  const [open, setOpen] = useState(false);
  const [pull, setPull] = useState(0);
  const start = useRef<number | null>(null);
  const part = () => {
    if (open) return;
    setOpen(true);
    done();
  };
  const drag = (e: PointerEvent<HTMLButtonElement>) => {
    if (start.current === null || open) return;
    setPull(Math.min(1, Math.abs(e.clientX - start.current) / (e.currentTarget.offsetWidth * 0.45)));
  };
  return (
    <div className={`${s.paper} ${s.cover}`} data-open={open}>
      <span className={s.year} aria-hidden="true">
        {[...String(f.year)].map((d, k) => (
          <b key={k} style={{ animationDelay: `${0.5 + k * 0.12}s` }}>
            {d}
          </b>
        ))}
      </span>
      <img src={lilyDots} alt="" className={s.coverLily} />
      <Winged src={butterfly} className={s.coverFly} />
      <div className={s.coverText}>
        <Kicker>{f.ledger === 'shared' ? 'том для двох' : 'особистий том'}</Kicker>
        <h2 className={s.script}>Рік у грошах</h2>
        <p className={s.small}>
          {dateLabel(f.from)} — {dateLabel(f.to)}
        </p>
      </div>
      <Stars seed={3} />
      <button
        type="button"
        data-own={!open || undefined}
        data-play
        className={s.curtain}
        style={{ ...vars({ '--pull': pull }), pointerEvents: open ? 'none' : undefined }}
        aria-label="Відкрити завісу"
        aria-hidden={open}
        tabIndex={open ? -1 : 0}
        onClick={part}
        onPointerDown={(e) => {
          start.current = e.clientX;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={drag}
        onPointerUp={() => {
          start.current = null;
          if (pull > 0.3) part();
          else setPull(0);
        }}
      >
        <i style={{ ...vars({ '--lace': `url("${lace}")` }) }} />
        <i style={{ ...vars({ '--lace': `url("${lace}")` }) }} />
        <span className={s.curtainText}>
          <span className={s.script}>Рік у грошах</span>
          <span className={s.hint}>← розсунь завісу →</span>
        </span>
      </button>
    </div>
  );
}

function Numbers({ f }: SlideProps) {
  const left = f.income !== null ? f.income - f.spent : null;
  const rows: [string, string][] = [
    ...(f.income ? ([['доходи', formatMoneyWhole(f.income)]] as [string, string][]) : []),
    ...(left !== null && f.income
      ? ([[left >= 0 ? 'лишилось' : 'понад доходи', formatMoneyWhole(Math.abs(left))]] as [string, string][])
      : []),
    ['покупок', String(f.count)],
    ['щодня', formatMoneyWhole(f.perDay)],
  ];
  return (
    <div className={`${s.dark} ${s.numbers}`}>
      <article className={s.news}>
        <header>
          <span>№ {f.days}</span>
          <h2>Вісник витрат</h2>
          <span>{f.year}</span>
        </header>
        <p className={s.newsLead}>Сенсація! Стало відомо, скільки коштував цілий рік</p>
        <strong className={s.newsSum}>
          <Money value={f.spent} delay={900} ms={2200} />
        </strong>
        <div className={s.newsBody}>
          <figure>
            <img src={cat} alt="" />
            <figcaption>Свідок подій від коментарів утримався</figcaption>
          </figure>
          <dl>
            {rows.map(([k, v], n) => (
              <div key={k} style={{ animationDelay: `${1.5 + n * 0.25}s` }}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </article>
    </div>
  );
}

function Guess({ f }: SlideProps) {
  const done = useDone();
  const top = f.categories.slice(0, 3);
  // The same order each time for one year, but never simply largest first.
  const cards = useMemo(() => {
    const turn = (f.year + top[0].name.length) % 2;
    return turn ? [top[1], top[0], top[2]] : [top[2], top[1], top[0]];
  }, []);
  const [picked, setPicked] = useState<number | null>(null);
  const [open, setOpen] = useState(0);
  const right = picked !== null && cards[picked] === top[0];

  // The eye opens wide on the answer; until then it only peeps now and then.
  useEffect(() => {
    if (picked === null) {
      const t = setInterval(() => setOpen((o) => (o ? 0 : 1)), 1300);
      return () => clearInterval(t);
    }
    const steps = [1, 2, 3, 3, 3, 1, 3].map((o, k) => setTimeout(() => setOpen(o), 350 + k * 130));
    return () => steps.forEach(clearTimeout);
  }, [picked]);

  return (
    <div className={`${s.paper} ${s.guess}`}>
      <Stars seed={21} n={7} />
      <Eye open={open} className={s.guessEye} />
      <h2 className={s.title}>
        {picked === null
          ? 'Куди пішло найбільше?'
          : right
            ? say(f, 'Око бачить: ти знаєш себе', 'Око бачить: ти знаєш себе', 'Око бачить: ви знаєте себе')
            : say(f, 'Око бачить усе. А ти — ні', 'Око бачить усе. А ти — ні', 'Око бачить усе. А ви — ні')}
      </h2>
      <div className={s.cards}>
        {cards.map((c, k) => (
          <button
            key={c.name}
            type="button"
            data-own={picked === null || undefined}
            data-play
            className={s.tarot}
            data-open={picked !== null}
            data-top={picked !== null && c === top[0]}
            style={{ ...vars({ '--turn': `${(k - 1) * 7}deg` }), animationDelay: `${0.4 + k * 0.15}s` }}
            disabled={picked !== null}
            aria-label={picked === null ? `Карта ${k + 1}: ${c.name}` : `${c.name}: ${c.share}%`}
            onClick={() => {
              setPicked(k);
              done();
            }}
          >
            <span
              className={s.tarotIn}
              style={{ transitionDelay: `${picked === null ? 0 : Math.abs(k - picked) * 0.25}s` }}
            >
              <span className={s.tarotBack}>
                <Ink src={starsArt} className={s.cardStar} />
                <b style={{ fontSize: fit(longest(c.name), 5, 35, 1, 2.6) }}>{c.name}</b>
              </span>
              <span className={s.tarotFront}>
                <b style={{ fontSize: fit(longest(c.name), 5, 35, 1, 2.6) }}>{c.name}</b>
                <strong>{c.share}%</strong>
                <small>{formatMoneyWhole(c.amount)}</small>
              </span>
            </span>
          </button>
        ))}
      </div>
      <p className={s.hint}>{picked === null ? 'обери карту' : `${top[0].name}: ${top[0].share}% усіх витрат`}</p>
    </div>
  );
}

function Categories({ f }: SlideProps) {
  const top = f.categories.slice(0, 5);
  return (
    <div className={`${s.paper} ${s.categories}`}>
      <Ink src={lilySoft} className={s.catLily} />
      <Kicker>п'ять головних</Kicker>
      <h2 className={s.title}>На що пішов рік</h2>
      <ol>
        {top.map((c, k) => (
          <li key={c.name} style={{ ...vars({ '--at': `${0.5 + k * 0.28}s` }) }}>
            <span className={s.rank}>{k + 1}</span>
            <span className={s.catName}>{c.name}</span>
            <span className={s.catSum}>{formatMoneyWhole(c.amount)}</span>
            <span
              className={s.ribbon}
              style={{
                ...vars({ '--src': `url("${ribbon}")` }),
                width: `${Math.max(9, (c.amount / top[0].amount) * 100)}%`,
              }}
            />
          </li>
        ))}
      </ol>
    </div>
  );
}

function Months({ f }: SlideProps) {
  const max = Math.max(1, ...f.months.map((m) => m.spent ?? 0));
  const first = f.months.findIndex((m) => m.spent === max);
  const [at, setAt] = useState(first);
  const m = f.months[at];
  const mark =
    m.month === f.dearest?.month ? 'найдорожчий' : m.month === f.cheapest?.month ? 'найощадніший' : 'витрачено';
  return (
    <div className={`${s.dark} ${s.months}`}>
      <Winged src={moth} className={s.moth} style={{ left: `${6 + ((at + 0.5) / 12) * 84}%` }} />
      <Kicker>дванадцять свічок</Kicker>
      <h2 className={s.title}>{monthLabel(m.month).replace(/ \d+$/, '')}</h2>
      <p className={s.monthSum} aria-live="polite">
        <strong>{formatMoneyWhole(m.spent ?? 0)}</strong>
        <span>{mark}</span>
      </p>
      <div className={s.candles} data-own>
        {f.months.map((x, k) => (
          <button
            key={x.month}
            type="button"
            className={s.candle}
            disabled={x.spent === null}
            aria-pressed={k === at}
            aria-label={`${monthLabel(x.month)}: ${x.spent === null ? 'немає записів' : formatMoneyWhole(x.spent)}`}
            style={{
              ...vars({
                '--h': x.spent ? 0.1 + (x.spent / max) * 0.9 : 0.05,
                '--at': `${0.3 + k * 0.09}s`,
                '--n': noise(k),
              }),
            }}
            onClick={() => setAt(k)}
          >
            <span className={s.wax}>{x.spent ? <i className={s.flame} /> : null}</span>
            <small>{monthShort(x.month)}</small>
          </button>
        ))}
      </div>
      <p className={s.hint}>торкнись свічки</p>
    </div>
  );
}

const BULBS = [
  [7.9, 43.6],
  [25.6, 38.6],
  [30.2, 47.8],
  [68.6, 46.9],
  [72.3, 38.1],
  [91.1, 44.2],
];

function TopDay({ f }: SlideProps) {
  const [push, setPush] = useState(0);
  const d = f.topDay!;
  const month = monthOf(d.date);
  const more = d.items.length - 4;
  return (
    <div className={`${s.paper} ${s.topDay}`}>
      <button
        type="button"
        data-own
        key={push}
        className={s.chandelier}
        data-push={push > 0}
        aria-label="Гойднути люстру"
        onClick={() => setPush((n) => n + 1)}
      >
        <img src={chandelier} alt="" />
        {BULBS.map(([x, y], k) => (
          <i key={k} style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${k * -0.37}s` }} />
        ))}
      </button>
      <div className={s.leaf}>
        <span>{monthGenitive(month)}</span>
        <b>{Number(d.date.slice(8))}</b>
      </div>
      <Kicker>найдорожчий день</Kicker>
      <strong className={s.big}>
        <Money value={d.amount} delay={700} />
      </strong>
      <ul className={s.dayList}>
        {d.items.slice(0, 4).map((x, k) => (
          <li key={k} style={{ animationDelay: `${1.3 + k * 0.2}s` }}>
            <span>{x.name}</span>
            <span>{formatMoneyWhole(x.amount)}</span>
          </li>
        ))}
        {more > 0 && <li style={{ animationDelay: '2.1s' }}>і ще {more}</li>}
      </ul>
    </div>
  );
}

/** A cover of ink with a ragged edge and drops around it. */
function spill(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = '#141313';
  // Soft lobes of different sizes, as spilt ink runs.
  const at = (k: number) => {
    const a = (k / 22) * Math.PI * 2;
    const r = 0.8 + noise((k % 22) + 3) * 0.2;
    return [w / 2 + Math.cos(a) * (w / 2) * r, h / 2 + Math.sin(a) * (h / 2) * r] as const;
  };
  ctx.beginPath();
  for (let k = 0; k <= 22; k++) {
    const [x, y] = at(k);
    const [nx, ny] = at(k + 1);
    if (k === 0) ctx.moveTo((x + nx) / 2, (y + ny) / 2);
    else ctx.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2);
  }
  ctx.fill();
  for (let k = 0; k < 26; k++) {
    const a = noise(k + 200) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(w / 2 + Math.cos(a) * w * 0.46, h / 2 + Math.sin(a) * h * 0.46, w * (0.006 + noise(k + 300) * 0.02), 0, 7);
    ctx.fill();
  }
}

function Biggest({ f }: SlideProps) {
  const done = useDone();
  const [clear, setClear] = useState(false);
  const b = f.biggest!;
  return (
    <div className={`${s.paper} ${s.biggest}`} data-clear={clear}>
      <img src={lilyDots} alt="" className={s.bigLily} />
      <Kicker>найбільша покупка року</Kicker>
      <h2 className={s.title} style={{ fontSize: fit(b.name, 13, 130, 2) }}>
        {b.name}
      </h2>
      <p className={s.small}>
        {b.category} · {dateLabel(b.date)}
      </p>
      <div className={s.secret}>
        <strong>{formatMoneyWhole(b.amount)}</strong>
        <Scratch
          className={s.blot}
          label="Стерти чорнило й побачити суму"
          paint={spill}
          onClear={() => {
            setClear(true);
            done();
          }}
        />
      </div>
      <p className={s.hint}>{clear ? 'цензуру знято' : 'зітри чорнило пальцем'}</p>
      {clear && <Burst n={16} />}
    </div>
  );
}

/** Ink stars flying out from the middle. */
function Burst({ n }: { n: number }) {
  return (
    <div aria-hidden="true" className={s.burst}>
      {Array.from({ length: n }, (_, k) => (
        <Ink
          key={k}
          src={k % 2 ? starA : starB}
          style={{
            ...vars({ '--a': `${(k / n) * 360 + noise(k) * 20}deg`, '--r': `${32 + noise(k + 9) * 34}cqw` }),
            width: `${4 + noise(k + 3) * 6}cqw`,
          }}
        />
      ))}
    </div>
  );
}

function Weekdays({ f }: SlideProps) {
  const max = Math.max(1, ...f.weekdays);
  const min = Math.min(...f.weekdays);
  const top = f.weekdays.indexOf(max);
  const [wink, setWink] = useState<number | null>(null);
  useEffect(() => {
    let back: ReturnType<typeof setTimeout>;
    const t = setInterval(() => {
      setWink(Math.floor(Math.random() * 7));
      back = setTimeout(() => setWink(null), 170);
    }, 900);
    return () => {
      clearInterval(t);
      clearTimeout(back);
    };
  }, []);
  return (
    <div className={`${s.dark} ${s.weekdays}`}>
      <Kicker>тиждень крізь пальці</Kicker>
      <h2 className={s.title}>Найширше очі розплющує {WEEKDAYS[top]}</h2>
      <ul>
        {f.weekdays.map((v, k) => (
          <li key={k} data-top={k === top} style={{ animationDelay: `${0.35 + k * 0.12}s` }}>
            <span>{WEEKDAYS[k]}</span>
            <button type="button" data-own aria-label={`Підморгнути: ${WEEKDAYS[k]}`} onClick={() => setWink(k)}>
              <Eye open={wink === k ? 0 : v === 0 ? 0 : k === top ? 3 : v > min + (max - min) * 0.45 ? 2 : 1} />
            </button>
            <span>{formatMoneyWhole(v)}</span>
          </li>
        ))}
      </ul>
      <p className={s.small}>у середньому за день</p>
    </div>
  );
}

function Quiet({ f }: SlideProps) {
  const q = f.quiet!;
  const beads = Math.min(q.run, 31);
  const [purr, setPurr] = useState(0);
  return (
    <div className={`${s.paper} ${s.quiet}`}>
      <img src={rosary} alt="" className={s.rosary} />
      <Kicker>обітниця тиші</Kicker>
      <strong className={s.huge}>{q.run}</strong>
      <h2 className={s.title}>
        {plural(q.run, 'день', 'дні', 'днів').replace(/^\d+ /, '')} поспіль без жодної витрати
      </h2>
      <p className={s.small}>
        {dateLabel(q.from)} — {dateLabel(q.to)}
      </p>
      <div className={s.beads} aria-hidden="true">
        {Array.from({ length: beads }, (_, k) => (
          <i key={k} style={{ animationDelay: `${0.6 + k * (1.4 / beads)}s` }} />
        ))}
      </div>
      <p className={s.quietAll}>
        А всього за рік таких днів <b>{q.days}</b>
      </p>
      <button
        type="button"
        data-own
        data-play
        className={s.cat}
        aria-label="Погладити кота"
        onClick={() => setPurr((n) => n + 1)}
      >
        <img src={cat} alt="" key={purr} data-purr={purr > 0} />
        {purr > 0 && (
          <span key={`p${purr}`} className={s.purr}>
            {['мур', 'мяу?', 'ще', 'муррр', 'де їжа'][purr % 5]}
          </span>
        )}
      </button>
    </div>
  );
}

function Store({ f }: SlideProps) {
  const [first, ...rest] = f.stores;
  const [mine, setMine] = useState<{ x: number; y: number; k: number }[]>([]);
  const n = Math.min(first.visits, 11);
  const kiss = (k: number, x: number, y: number, at: number, w = 21) => (
    <Ink
      key={k}
      src={KISSES[k % 3]}
      className={s.kiss}
      style={{
        ...vars({ '--turn': `${noise(k + 5) * 80 - 40}deg` }),
        left: `${x}%`,
        top: `${y}%`,
        width: `${w}cqw`,
        animationDelay: `${at}s`,
      }}
    />
  );
  return (
    <div
      className={`${s.paper} ${s.store}`}
      data-own
      onClick={(e) => {
        const box = e.currentTarget.getBoundingClientRect();
        const x = ((e.clientX - box.left) / box.width) * 100;
        const y = ((e.clientY - box.top) / box.height) * 100;
        setMine((l) => [...l.slice(-14), { x, y, k: (l.at(-1)?.k ?? 100) + 1 }]);
      }}
    >
      {Array.from({ length: n }, (_, k) => {
        // Around the letter, not over its words.
        const a = (k / n) * Math.PI * 2 + 0.4;
        return kiss(
          k,
          50 + Math.cos(a) * (38 + noise(k) * 8),
          50 + Math.sin(a) * (34 + noise(k + 20) * 8),
          0.7 + k * 0.14,
        );
      })}
      {mine.map((m) => kiss(m.k, m.x, m.y, 0, 24))}
      <div className={s.letter}>
        <Kicker>лист до улюбленого магазину</Kicker>
        <p className={s.script}>Мій скарбе</p>
        <h2 className={s.storeName} style={{ fontSize: fit(first.name, 17, 120) }}>
          {first.name}
        </h2>
        <p className={s.letterText}>
          цього року {say(f, 'я приходила', 'я приходив', 'ми приходили')} до тебе{' '}
          <b>{plural(first.visits, 'раз', 'рази', 'разів')}</b> і {say(f, 'лишила', 'лишив', 'лишили')} тобі{' '}
          <b>{formatMoneyWhole(first.amount)}</b>.
        </p>
        {rest.length > 0 && (
          <p className={s.small}>
            P. S. Так, були й інші:{' '}
            {rest
              .slice(0, 2)
              .map((x) => `${x.name} (${x.visits})`)
              .join(', ')}
          </p>
        )}
      </div>
      <p className={s.hint}>торкайся, щоб цілувати</p>
    </div>
  );
}

function Product({ f }: SlideProps) {
  const [first, ...rest] = f.products;
  return (
    <div className={`${s.dark} ${s.product}`}>
      <div aria-hidden="true" className={s.rain}>
        {Array.from({ length: 12 }, (_, k) => (
          <Ink
            key={k}
            src={cherries}
            style={{
              left: `${noise(k + 40) * 92}%`,
              width: `${9 + noise(k + 60) * 12}cqw`,
              animationDuration: `${6 + noise(k + 80) * 6}s`,
              animationDelay: `${noise(k + 90) * -12}s`,
            }}
          />
        ))}
      </div>
      <Ink src={cherries} className={s.bigCherries} />
      <Kicker>продукт року</Kicker>
      <h2 className={s.title} style={{ fontSize: fit(first.name, 17, 135, 2) }}>
        {first.name}
      </h2>
      <p className={s.productTimes}>
        <strong>{first.times}</strong>
        <span>{plural(first.times, 'раз', 'рази', 'разів').replace(/^\d+ /, '')} у кошику</span>
      </p>
      <p className={s.small}>разом на {formatMoneyWhole(first.spent)}</p>
      {rest.length > 0 && (
        <ol className={s.runners}>
          {rest.slice(0, 3).map((p, k) => (
            <li key={p.name}>
              <i>{k + 2}</i> {p.name} <span>×{p.times}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function Prices({ f }: SlideProps) {
  const pins = [moth, dragonfly, butterfly];
  const [free, setFree] = useState<ReadonlySet<number>>(new Set());
  return (
    <div className={`${s.paper} ${s.prices}`}>
      <Kicker>колекція подорожчань</Kicker>
      <h2 className={s.title}>Що відростило крила</h2>
      <div className={s.box}>
        {f.dearer.map((p, k) => (
          <button
            key={p.name}
            type="button"
            data-own
            data-play
            className={s.pinned}
            data-free={free.has(k)}
            aria-label={`Відпустити: ${p.name}`}
            style={{ animationDelay: `${0.4 + k * 0.25}s` }}
            onClick={() => setFree((x) => new Set(x).add(k))}
          >
            <Winged src={pins[k]} />
            <span className={s.tag}>
              <b>{p.name}</b>
              <span>
                {formatMoney(p.first)} → {formatMoney(p.last)}/{PER[p.unit]}
              </span>
              <strong>+{p.change}%</strong>
            </span>
          </button>
        ))}
      </div>
      {f.cheaper && (
        <p className={s.small}>
          А {f.cheaper.name.toLocaleLowerCase('uk')} — навпаки: −{Math.abs(f.cheaper.change)}%
        </p>
      )}
      <p className={s.hint}>{free.size === f.dearer.length ? 'полетіли, як і ціни' : 'торкнись, щоб відпустити'}</p>
    </div>
  );
}

function Recurring({ f }: SlideProps) {
  const total = f.recurring.reduce((a, r) => a + r.total, 0);
  return (
    <div className={`${s.dark} ${s.recurring}`}>
      <svg className={s.clock} viewBox="-100 -100 200 200" aria-hidden="true">
        <circle r="96" />
        <circle r="88" />
        {['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'].map((t, k) => (
          <text key={t} transform={`rotate(${k * 30}) translate(0 -72)`}>
            {t}
          </text>
        ))}
        {Array.from({ length: 60 }, (_, k) => (
          <path key={k} d={k % 5 ? 'M0-88V-85' : 'M0-88V-81'} transform={`rotate(${k * 6})`} />
        ))}
        <path className={s.hour} d="M-3 10L0-46 3 10Z" />
        <path className={s.minute} d="M-2 14L0-68 2 14Z" />
        <circle r="4" className={s.pivot} />
      </svg>
      <Kicker>щомісяця, як годинник</Kicker>
      <strong className={s.big}>
        <Money value={total} delay={600} />
      </strong>
      <ul className={s.dayList}>
        {f.recurring.slice(0, 5).map((r, k) => (
          <li key={r.name} style={{ animationDelay: `${1 + k * 0.2}s` }}>
            <span>{r.name}</span>
            <span>
              {formatMoneyWhole(r.amount)} × {r.months}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Two({ f }: SlideProps) {
  const t = f.two!;
  const sum = t.her + t.his;
  const her = sum ? Math.round((t.her / sum) * 100) : 50;
  return (
    <div className={`${s.paper} ${s.two}`}>
      <div className={s.swans} aria-hidden="true" style={{ ...vars({ '--src': `url("${swans}")` }) }}>
        <i />
        <i />
      </div>
      <div aria-hidden="true" className={s.hearts}>
        {Array.from({ length: 9 }, (_, k) => (
          <span
            key={k}
            style={{
              left: `${22 + noise(k + 11) * 56}%`,
              animationDelay: `${1.6 + k * 0.45}s`,
              fontSize: `${4 + noise(k) * 5}cqw`,
            }}
          >
            ♥
          </span>
        ))}
      </div>
      <Kicker>ми двоє</Kicker>
      <strong className={s.big}>
        <Money value={sum} delay={900} />
      </strong>
      <p className={s.small}>{plural(t.count, 'спільна витрата', 'спільні витрати', 'спільних витрат')} за рік</p>
      <div className={s.scale}>
        <span>
          {PERSON_MARK.her} {her}%<small>{formatMoneyWhole(t.her)}</small>
        </span>
        <span>
          {PERSON_MARK.his} {100 - her}%<small>{formatMoneyWhole(t.his)}</small>
        </span>
        <i style={{ ...vars({ '--her': her / 100 }) }} />
      </div>
      {t.repaidCount > 0 && (
        <p className={s.letterText}>
          І повернули одне одному <b>{plural(t.repaidCount, 'Борг', 'Борги', 'Боргів')}</b> на{' '}
          {formatMoneyWhole(t.repaid)}. Честь врятовано.
        </p>
      )}
    </div>
  );
}

const CHARACTERS: Record<
  CharacterId,
  { name: [her: string, his: string, us: string]; art: string; text: (f: YearFacts) => string }
> = {
  keeper: {
    name: ['Хранителька скарбів', 'Хранитель скарбів', 'Хранителі скарбів'],
    art: moth,
    text: (f) =>
      `Гроші приходили — і лишалися. У скрині осіло ${Math.round(((f.income! - f.spent) / f.income!) * 100)}% доходу.`,
  },
  quiet: {
    name: ['Господиня тиші', 'Господар тиші', 'Господарі тиші'],
    art: cat,
    text: (f) => `${plural(f.quiet?.days ?? 0, 'день', 'дні', 'днів')} без жодної витрати. Гаманець спав і бачив сни.`,
  },
  loyal: {
    name: ['Вірне серце', 'Вірне серце', 'Вірні серця'],
    art: lilySoft,
    text: (f) => `Одна пристрасть на весь рік: ${f.categories[0].name}. Їй дісталося ${f.categories[0].share}% усього.`,
  },
  weekend: {
    name: ['Зірка вихідних', 'Зірка вихідних', 'Зірки вихідних'],
    art: chandelier,
    text: () => 'Будні — лише антракт. Справжнє життя, і справжні витрати, починаються в суботу.',
  },
  devoted: {
    name: ['Муза магазину', 'Лицар магазину', 'Кохання магазину'],
    art: kiss0,
    text: (f) => `${f.stores[0]?.name} давно чекає біля дверей. І, здається, це взаємно.`,
  },
  collector: {
    name: ['Колекціонерка дрібниць', 'Колекціонер дрібниць', 'Колекціонери дрібниць'],
    art: butterfly,
    text: (f) =>
      `${plural(f.count, 'покупка', 'покупки', 'покупок')} за рік. Щастя ховається в дрібницях, і тут зібрано їх усі.`,
  },
  balance: {
    name: ['Майстриня рівноваги', 'Майстер рівноваги', 'Майстри рівноваги'],
    art: dragonfly,
    text: () => 'Ні крайнощів, ні скандалів. Преса розчарована, гаманець — у захваті.',
  },
};

function Finale({ f, onAgain, onClose }: SlideProps) {
  const [open, setOpen] = useState(false);
  const c = CHARACTERS[f.character];
  const name = say(f, ...c.name);
  return (
    <div className={`${s.dark} ${s.finale}`} data-open={open}>
      <i aria-hidden="true" className={s.finaleLace} style={{ ...vars({ '--lace': `url("${lace}")` }) }} />
      <Kicker>
        {open
          ? say(f, 'твій грошовий характер', 'твій грошовий характер', 'ваш грошовий характер')
          : 'остання карта року'}
      </Kicker>
      <button
        type="button"
        data-own
        data-play
        className={`${s.tarot} ${s.fate}`}
        data-open={open}
        aria-label={open ? `${name}. ${c.text(f)}` : 'Перевернути карту'}
        onClick={() => setOpen(true)}
      >
        <span className={s.tarotIn}>
          <span className={s.tarotBack}>
            <Ink src={starsArt} className={s.cardStar} />
          </span>
          <span className={s.tarotFront}>
            <small>{f.year}</small>
            <img src={c.art} alt="" />
            <b>{name}</b>
            <span>{c.text(f)}</span>
          </span>
        </span>
      </button>
      {open ? (
        <>
          <Burst n={22} />
          <p className={`${s.script} ${s.fin}`}>Кінець тому</p>
          <div className={s.actions} data-own>
            <button type="button" onClick={onAgain}>
              Спочатку
            </button>
            <button type="button" onClick={onClose}>
              Закрити
            </button>
          </div>
        </>
      ) : (
        <p className={s.hint}>торкнись карти</p>
      )}
    </div>
  );
}

/** Beside the page on a wide screen: wine under black lace. */
function Backdrop() {
  return <div aria-hidden="true" className={s.backdrop} style={{ ...vars({ '--lace': `url("${lace}")` }) }} />;
}

/** Over every slide: paper grain, a scratch of film now and then, darker corners. */
function Overlay() {
  return <div aria-hidden="true" className={s.film} />;
}

const DARK = ['numbers', 'months', 'weekdays', 'product', 'recurring', 'finale'];

export const noirYear: YearSkin = {
  className: s.show,
  slides: {
    cover: Cover,
    numbers: Numbers,
    guess: Guess,
    categories: Categories,
    months: Months,
    topDay: TopDay,
    biggest: Biggest,
    weekdays: Weekdays,
    quiet: Quiet,
    store: Store,
    product: Product,
    prices: Prices,
    recurring: Recurring,
    two: Two,
    finale: Finale,
  },
  seconds: { months: 12, store: 12, prices: 12 },
  waits: ['cover', 'guess', 'biggest'],
  // A dark page spills over the last one as ink; a light one is turned to.
  enter: (to) => (DARK.includes(to) ? 'ink' : 'turn'),
  enterMs: 900,
  Backdrop,
  Overlay,
};
