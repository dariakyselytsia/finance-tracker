import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { dateLabel, monthGenitive, monthLabel, monthOf, monthShort } from '../../../../data/dates';
import { formatMoney, formatMoneyWhole } from '../../../../data/money';
import { PERSON_MARK } from '../../people';
import b from '../base.module.css';
import {
  Balls,
  Burst,
  characterOf,
  fit,
  longest,
  Money,
  noise,
  PER,
  plural,
  say,
  Scratch,
  useDone,
  useGuess,
  useHold,
  useMonth,
  vars,
  WEEKDAYS,
} from '../kit';
import type { SlideProps, YearSkin } from '../YearShow';
import n0 from './art/0.webp';
import n1 from './art/1.webp';
import n2 from './art/2.webp';
import n3 from './art/3.webp';
import n4 from './art/4.webp';
import n5 from './art/5.webp';
import n6 from './art/6.webp';
import n7 from './art/7.webp';
import n8 from './art/8.webp';
import n9 from './art/9.webp';
import bear from './art/bear.webp';
import bubble from './art/bubble.webp';
import dog from './art/dog.webp';
import eight from './art/eight.webp';
import pearl from './art/pearl.webp';
import splash from './art/splash.webp';
import ruby from './art/star-ruby.webp';
import violet from './art/star-violet.webp';
import s from './plum.module.css';

/** «Рік у грошах» in Plum Glass: things of glass and chrome, floating in the dark, that ring, melt and shatter. */

const DIGITS = [n0, n1, n2, n3, n4, n5, n6, n7, n8, n9];

/** A number poured out of chrome. */
function Chrome({ value, className = '' }: { value: number | string; className?: string }) {
  return (
    <span className={`${s.chrome} ${className}`} role="img" aria-label={String(value)}>
      {[...String(value)].map((d, k) => (
        <img key={k} src={DIGITS[Number(d)]} alt="" style={{ animationDelay: `${0.25 + k * 0.13}s` }} />
      ))}
    </span>
  );
}

const Glass = ({
  children,
  className = '',
  style,
}: {
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
}) => (
  <div className={`${s.glass} ${className}`} style={style}>
    {children}
  </div>
);

/** Drops of glass drifting up. */
function Drops({ n = 12, seed = 0 }: { n?: number; seed?: number }) {
  return (
    <div aria-hidden="true" className={s.drops}>
      {Array.from({ length: n }, (_, k) => (
        <i
          key={k}
          style={{
            left: `${noise(seed + k) * 100}%`,
            width: `${2 + noise(seed + k + 40) ** 2 * 11}cqw`,
            animationDuration: `${7 + noise(seed + k + 80) * 9}s`,
            animationDelay: `${noise(seed + k + 20) * -16}s`,
          }}
        />
      ))}
    </div>
  );
}

function Cover({ f }: SlideProps) {
  const done = useDone();
  const [open, setOpen] = useState(false);
  const { p, hold } = useHold(1300, () => {
    setOpen(true);
    done();
  });
  return (
    <div className={`${b.page} ${s.cover}`} data-open={open}>
      <Drops />
      {!open ? (
        <button
          type="button"
          data-play
          className={`${b.tap} ${s.orb}`}
          aria-label="Утримуй, щоб розбити кулю"
          {...hold}
        >
          <img
            src={bubble}
            alt=""
            style={{ transform: `scale(${1 + p * 0.32})`, filter: `brightness(${1 + p * 1.6})` }}
          />
          <span className={p > 0 ? s.shake : undefined}>
            <b>Рік</b>
            <b>у грошах</b>
          </span>
          <i style={vars({ '--p': p })} />
        </button>
      ) : (
        <>
          <Burst n={26} reach={110}>
            {(k) => <i className={s.shard} style={{ width: `${5 + noise(k) * 11}cqw` }} />}
          </Burst>
          <Chrome value={f.year} className={s.coverYear} />
          <h2 className={b.title}>Рік у грошах</h2>
          <p className={b.small}>
            {dateLabel(f.from)} — {dateLabel(f.to)}
          </p>
        </>
      )}
      {!open && <p className={b.hint}>утримуй кулю</p>}
    </div>
  );
}

function Numbers({ f }: SlideProps) {
  const part = f.income ? Math.min(1, f.spent / f.income) : 0.62;
  const rows: [string, string][] = [
    ...(f.income
      ? ([
          ['доходи', formatMoneyWhole(f.income)],
          ['лишилось', formatMoneyWhole(f.income - f.spent)],
        ] as [string, string][])
      : []),
    ['покупок', String(f.count)],
    ['щодня', formatMoneyWhole(f.perDay)],
  ];
  return (
    <div className={b.page}>
      <Drops seed={5} n={8} />
      <p className={b.kicker}>за рік утекло</p>
      <div className={s.flask} style={vars({ '--level': part })}>
        <i />
        <i />
        <strong>
          <Money value={f.spent} delay={500} ms={2200} />
        </strong>
        {f.income ? <small>{Math.round((f.spent / f.income) * 100)}% доходу</small> : null}
      </div>
      <div className={s.pills}>
        {rows.map(([k, v], n) => (
          <Glass key={k} className={s.pill} style={{ animationDelay: `${0.9 + n * 0.15}s, ${n * -1.3}s` }}>
            <small>{k}</small>
            <b>{v}</b>
          </Glass>
        ))}
      </div>
    </div>
  );
}

function Guess({ f }: SlideProps) {
  const { cards, top, picked, right, pick } = useGuess(f);
  const [told, setTold] = useState(false);
  useEffect(() => {
    if (picked === null) return;
    const t = setTimeout(() => setTold(true), 1200);
    return () => clearTimeout(t);
  }, [picked]);
  return (
    <div className={b.page}>
      <Drops seed={9} n={8} />
      <h2 className={b.title}>Куди пішло найбільше?</h2>
      <div className={s.eight} data-shake={picked !== null && !told}>
        <img src={eight} alt="" />
        <span className={s.answer} data-on={told} aria-live="polite">
          {told ? (right ? say(f, 'ти знала', 'ти знав', 'ви знали') : 'духи кажуть: ні') : ''}
        </span>
      </div>
      <div className={s.choices}>
        {cards.map((c, k) => (
          <button
            key={c.name}
            type="button"
            data-own={picked === null || undefined}
            data-play
            className={`${b.tap} ${s.glass} ${s.choice}`}
            data-picked={picked === k}
            data-top={told && c === top}
            disabled={picked !== null}
            style={{ animationDelay: `${0.4 + k * 0.14}s` }}
            onClick={() => pick(k)}
          >
            <b style={{ fontSize: fit(longest(c.name), 5.4, 80) }}>{c.name}</b>
            <span>{told ? `${c.share}%` : '?'}</span>
            <i style={{ width: told ? `${c.share}%` : 0 }} />
          </button>
        ))}
      </div>
      <p className={b.hint}>{told ? `${formatMoneyWhole(top.amount)} — ${top.name}` : 'спитай кулю'}</p>
    </div>
  );
}

const HUES = [322, 268, 210, 350, 180, 40];

function Categories({ f }: SlideProps) {
  const top = f.categories.slice(0, 6);
  return (
    <div className={`${b.page} ${s.spheres}`}>
      <p className={b.kicker}>на що пішов рік</p>
      <h2 className={b.title}>{top[0].name} — найважча куля</h2>
      <Balls
        className={s.pit}
        balls={top.map((c, k) => {
          const r = 0.09 + 0.2 * Math.sqrt(c.amount / top[0].amount);
          return {
            key: c.name,
            r,
            node: (
              <div className={s.sphere} style={vars({ '--h': HUES[k] })}>
                <b style={{ fontSize: `${Math.min(r * 34, (r * 270) / longest(c.name).length)}cqw` }}>{c.name}</b>
                <span style={{ fontSize: `${r * 34}cqw` }}>{c.share}%</span>
              </div>
            ),
          };
        })}
      />
      <p className={b.hint}>кидай їх</p>
    </div>
  );
}

function Months({ f }: SlideProps) {
  const { max, at, setAt, m, mark } = useMonth(f);
  return (
    <div className={b.page}>
      <p className={b.kicker}>дванадцять місяців</p>
      <div className={s.dial} data-own>
        <svg viewBox="-100 -100 200 200" style={{ transform: `rotate(${at * -30}deg)` }}>
          <defs>
            <linearGradient id="plum-ray" gradientUnits="userSpaceOnUse" x1="0" y1="-42" x2="0" y2="-98">
              <stop stopColor="#7b4dff" />
              <stop offset="1" stopColor="#ff7ac8" />
            </linearGradient>
          </defs>
          {f.months.map((x, k) => (
            <g
              key={x.month}
              transform={`rotate(${k * 30})`}
              className={s.ray}
              data-on={k === at}
              data-off={x.spent === null}
              role="button"
              tabIndex={0}
              aria-label={`${monthLabel(x.month)}: ${formatMoneyWhole(x.spent ?? 0)}`}
              onClick={() => x.spent !== null && setAt(k)}
              onKeyDown={(e) => e.key === 'Enter' && x.spent !== null && setAt(k)}
            >
              <rect x="-22" y="-100" width="44" height="62" fill="transparent" />
              <line y1="-47" y2="-92" className={s.tube} />
              <line
                y1="-47"
                y2={-47 - 45 * ((x.spent ?? 0) / max)}
                className={s.fill}
                style={{ animationDelay: `${k * 0.06}s` }}
              />
            </g>
          ))}
        </svg>
        <div className={s.hub} aria-live="polite">
          <img src={pearl} alt="" />
          <b>{monthLabel(m.month).replace(/ \d+$/, '')}</b>
          <strong>{formatMoneyWhole(m.spent ?? 0)}</strong>
          <small>{mark}</small>
        </div>
      </div>
      <div className={s.ticks} aria-hidden="true">
        {f.months.map((x, k) => (
          <span key={x.month} data-on={k === at}>
            {monthShort(x.month)}
          </span>
        ))}
      </div>
      <p className={b.hint}>торкайся променів</p>
    </div>
  );
}

function TopDay({ f }: SlideProps) {
  const d = f.topDay!;
  const [spin, setSpin] = useState(0);
  return (
    <div className={`${b.page} ${s.topDay}`}>
      <i className={s.beams} aria-hidden="true" />
      <button
        type="button"
        data-own
        className={`${b.tap} ${s.ruby}`}
        aria-label="Крутнути зірку"
        onClick={() => setSpin((n) => n + 1)}
      >
        <img src={ruby} alt="" style={{ transform: `rotateY(${spin * 360}deg)` }} />
      </button>
      <Chrome value={Number(d.date.slice(8))} className={s.dayNumber} />
      <p className={b.kicker}>{monthGenitive(monthOf(d.date))} · найдорожчий день</p>
      <strong className={b.big}>
        <Money value={d.amount} delay={600} />
      </strong>
      <ul className={`${b.list} ${s.glass} ${s.rows}`}>
        {d.items.slice(0, 4).map((x, k) => (
          <li key={k} style={vars({ '--i': k })}>
            <span>{x.name}</span>
            <span>{formatMoneyWhole(x.amount)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Breath on cold glass. */
function fog(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, '#a58fb8');
  g.addColorStop(1, '#6d5880');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  for (let k = 0; k < 420; k++) {
    ctx.fillStyle = `rgba(255,255,255,${0.05 + noise(k) * 0.2})`;
    ctx.beginPath();
    ctx.arc(noise(k + 1000) * w, noise(k + 2000) * h, w * (0.002 + noise(k + 3000) ** 3 * 0.014), 0, 7);
    ctx.fill();
  }
}

function Biggest({ f }: SlideProps) {
  const done = useDone();
  const [clear, setClear] = useState(false);
  const x = f.biggest!;
  return (
    <div className={b.page}>
      <Drops seed={30} n={9} />
      <img src={dog} alt="" className={s.dog} data-happy={clear} />
      <p className={b.kicker}>найбільша покупка</p>
      <h2 className={b.title} style={{ fontSize: fit(x.name, 11, 130, 2) }}>
        {x.name}
      </h2>
      <p className={b.small}>
        {x.category} · {dateLabel(x.date)}
      </p>
      <div className={`${s.glass} ${s.pane}`}>
        <strong>{formatMoneyWhole(x.amount)}</strong>
        <Scratch
          className={s.fog}
          label="Протерти скло й побачити суму"
          paint={fog}
          onClear={() => {
            setClear(true);
            done();
          }}
        />
      </div>
      <p className={b.hint}>{clear ? 'тепер видно' : 'протри запітніле скло'}</p>
    </div>
  );
}

function Weekdays({ f }: SlideProps) {
  const max = Math.max(1, ...f.weekdays);
  const top = f.weekdays.indexOf(max);
  const [at, setAt] = useState(top);
  return (
    <div className={b.page}>
      <Drops seed={44} n={7} />
      <p className={b.kicker}>сім перлин</p>
      <h2 className={b.title}>{at === top ? `Найбільша — ${WEEKDAYS[top]}` : WEEKDAYS[at]}</h2>
      <p className={s.dayMean} aria-live="polite">
        {formatMoneyWhole(f.weekdays[at])} <small>у середньому за день</small>
      </p>
      <div className={s.pearls} data-own>
        {f.weekdays.map((v, k) => (
          <button
            key={k}
            type="button"
            className={b.tap}
            data-on={k === at}
            aria-label={`${WEEKDAYS[k]}: ${formatMoneyWhole(v)}`}
            style={vars({ '--size': 0.3 + 0.7 * Math.sqrt(v / max), '--n': k })}
            onClick={() => setAt(k)}
          >
            <img src={pearl} alt="" />
            <span>{['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'нд'][k]}</span>
          </button>
        ))}
      </div>
      <p className={b.hint}>торкнись перлини</p>
    </div>
  );
}

/** The year as a sky: a star a day, the quiet ones shining. */
function Quiet({ f }: SlideProps) {
  const q = f.quiet!;
  const start = Math.round((Date.parse(q.from) - Date.parse(f.from)) / 86_400_000);
  return (
    <div className={`${b.page} ${s.quiet}`}>
      <div className={s.sky} aria-hidden="true">
        {f.daily.map((v, k) => (
          <i
            key={k}
            data-quiet={v === 0}
            data-run={k >= start && k < start + q.run}
            style={{ animationDelay: `${(k / f.daily.length) * 1.8}s, ${noise(k) * -4}s` }}
          />
        ))}
      </div>
      <p className={b.kicker}>темрява без витрат</p>
      <Chrome value={q.run} className={s.quietRun} />
      <h2 className={b.title}>{plural(q.run, 'день', 'дні', 'днів').replace(/^\d+ /, '')} тиші поспіль</h2>
      <p className={b.small}>
        {dateLabel(q.from)} — {dateLabel(q.to)}
        <br />
        кожна яскрава зірка вгорі — день без витрат, їх {q.days}
      </p>
    </div>
  );
}

function Store({ f }: SlideProps) {
  const [x, ...rest] = f.stores;
  const [rings, setRings] = useState<{ x: number; y: number; k: number }[]>([]);
  return (
    <div
      className={b.page}
      data-own
      onClick={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        setRings((l) => [...l.slice(-7), { x: e.clientX - r.left, y: e.clientY - r.top, k: (l.at(-1)?.k ?? 0) + 1 }]);
      }}
    >
      <img src={splash} alt="" className={s.splash} />
      {rings.map((o) => (
        <i key={o.k} className={s.ring} style={{ left: o.x, top: o.y }} aria-hidden="true" />
      ))}
      <p className={b.kicker}>тебе тягне сюди</p>
      <h2 className={s.storeName} style={{ fontSize: fit(x.name, 17, 118) }}>
        {x.name}
      </h2>
      <Chrome value={x.visits} className={s.visits} />
      <p className={b.small}>
        {plural(x.visits, 'візит', 'візити', 'візитів').replace(/^\d+ /, '')} · {formatMoneyWhole(x.amount)}
      </p>
      {rest.length > 0 && (
        <div className={s.pills}>
          {rest.slice(0, 2).map((r) => (
            <Glass key={r.name} className={s.pill}>
              <small>{r.name}</small>
              <b>{r.visits}</b>
            </Glass>
          ))}
        </div>
      )}
      <p className={b.hint}>торкайся хрому</p>
    </div>
  );
}

function Product({ f }: SlideProps) {
  const [x, ...rest] = f.products;
  const [taps, setTaps] = useState(0);
  return (
    <div className={b.page}>
      <p className={b.kicker}>продукт року</p>
      <button
        type="button"
        data-own
        data-play
        className={`${b.tap} ${s.bear}`}
        aria-label="Потиснути ведмедика"
        onClick={() => setTaps((n) => n + 1)}
      >
        <img key={taps} src={bear} alt="" data-squish={taps > 0} />
        {Array.from({ length: Math.min(taps, 14) }, (_, k) => (
          <img
            key={`b${k}`}
            src={bear}
            alt=""
            className={s.cub}
            style={vars({ '--x': `${noise(k + 2) * 150 - 75}cqw`, '--h': `${noise(k + 30) * 300}deg` })}
          />
        ))}
      </button>
      <h2 className={b.title} style={{ fontSize: fit(x.name, 14, 130, 2) }}>
        {x.name}
      </h2>
      <p className={s.times}>
        <b>×{x.times}</b> {plural(x.times, 'раз', 'рази', 'разів').replace(/^\d+ /, '')} на {formatMoneyWhole(x.spent)}
      </p>
      {rest.length > 0 && (
        <p className={b.small}>
          далі:{' '}
          {rest
            .slice(0, 3)
            .map((r) => `${r.name} ×${r.times}`)
            .join(' · ')}
        </p>
      )}
      <p className={b.hint}>тисни ведмедика</p>
    </div>
  );
}

function Prices({ f }: SlideProps) {
  const top = Math.max(...f.dearer.map((p) => p.change));
  const [popped, setPopped] = useState<ReadonlySet<number>>(new Set());
  return (
    <div className={`${b.page} ${s.prices}`}>
      <p className={b.kicker}>злетіло в ціні</p>
      <h2 className={b.title}>Що надулося за рік</h2>
      <div className={s.air}>
        {f.dearer.map((p, k) => (
          <button
            key={p.name}
            type="button"
            data-own
            data-play
            className={`${b.tap} ${s.balloon}`}
            data-popped={popped.has(k)}
            style={vars({ '--size': 0.62 + 0.38 * (p.change / top), '--n': k })}
            aria-label={`${p.name}: +${p.change}%`}
            onClick={() => setPopped((o) => new Set(o).add(k))}
          >
            <img src={bubble} alt="" />
            <strong>+{p.change}%</strong>
            <b style={{ fontSize: fit(longest(p.name), 4.2, 34, 1, 2.6) }}>{p.name}</b>
            <small>
              {formatMoney(p.first)} → {formatMoney(p.last)}/{PER[p.unit]}
            </small>
          </button>
        ))}
      </div>
      {f.cheaper && (
        <p className={b.small}>
          А {f.cheaper.name.toLocaleLowerCase('uk')} здулися на {Math.abs(f.cheaper.change)}%
        </p>
      )}
      <p className={b.hint}>лускай бульбашки</p>
    </div>
  );
}

function Recurring({ f }: SlideProps) {
  const list = f.recurring.slice(0, 5);
  const total = f.recurring.reduce((a, r) => a + r.total, 0);
  return (
    <div className={b.page}>
      <p className={b.kicker}>на постійній орбіті</p>
      <div className={s.system}>
        <img src={pearl} alt="" />
        <strong>
          <Money value={total} delay={500} />
        </strong>
        {list.map((r, k) => (
          <i
            key={r.name}
            style={vars({ '--d': `${46 + k * 11}cqw`, '--s': `${9 + k * 5}s`, '--n': k, '--h': HUES[k] })}
            aria-hidden="true"
          >
            <b />
          </i>
        ))}
      </div>
      <ul className={`${b.list} ${s.glass} ${s.rows}`}>
        {list.map((r, k) => (
          <li key={r.name} style={vars({ '--i': k })}>
            <span>
              <i className={s.dot} style={vars({ '--h': HUES[k] })} /> {r.name}
            </span>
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
  const her = t.her + t.his ? Math.round((t.her / (t.her + t.his)) * 100) : 50;
  return (
    <div className={b.page}>
      <svg width="0" height="0" aria-hidden="true" style={{ position: 'absolute' }}>
        <filter id="plum-goo">
          <feGaussianBlur in="SourceGraphic" stdDeviation="13" />
          <feColorMatrix values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -9" />
        </filter>
      </svg>
      <p className={b.kicker}>дві краплі</p>
      <div className={s.lava}>
        <div aria-hidden="true">
          <i style={vars({ '--w': `${26 + her * 0.34}cqw` })} />
          <i style={vars({ '--w': `${26 + (100 - her) * 0.34}cqw` })} />
          <i />
          <i />
        </div>
        <span>
          <b>{PERSON_MARK.her}</b> {her}%<small>{formatMoneyWhole(t.her)}</small>
        </span>
        <span>
          <b>{PERSON_MARK.his}</b> {100 - her}%<small>{formatMoneyWhole(t.his)}</small>
        </span>
      </div>
      <strong className={b.big}>
        <Money value={t.her + t.his} delay={600} />
      </strong>
      <p className={b.small}>
        {plural(t.count, 'спільна витрата', 'спільні витрати', 'спільних витрат')} злилися в одну
        {t.repaidCount > 0 && (
          <>
            <br />і {plural(t.repaidCount, 'Борг розчинився', 'Борги розчинилися', 'Боргів розчинилося')} на{' '}
            {formatMoneyWhole(t.repaid)}
          </>
        )}
      </p>
    </div>
  );
}

function Finale({ f, onAgain, onClose }: SlideProps) {
  const [open, setOpen] = useState(false);
  const { p, hold } = useHold(1200, () => setOpen(true));
  const c = characterOf(f);
  return (
    <div className={`${b.page} ${s.finale}`} data-open={open}>
      <Drops seed={70} />
      <p className={b.kicker}>
        {open ? say(f, 'твій грошовий характер', 'твій грошовий характер', 'ваш грошовий характер') : 'усередині — ти'}
      </p>
      {!open ? (
        <button type="button" data-play className={`${b.tap} ${s.crystal}`} aria-label="Утримуй кристал" {...hold}>
          <img
            src={violet}
            alt=""
            style={{ scale: String(1 + p * 0.25), filter: `brightness(${1 + p * 2.4}) saturate(${1 + p})` }}
          />
        </button>
      ) : (
        <>
          <Burst n={30} reach={120}>
            {(k) => <img src={k % 3 ? violet : ruby} alt="" style={{ width: `${4 + noise(k) * 9}cqw` }} />}
          </Burst>
          <Glass className={s.fate}>
            <img src={violet} alt="" />
            <h2 style={{ fontSize: fit(longest(c.name), 12, 100) }}>{c.name}</h2>
            <p>{c.why}</p>
            <small>
              {f.year} · {formatMoneyWhole(f.spent)}
            </small>
          </Glass>
          <div className={s.actions} data-own>
            <button type="button" className={s.glass} onClick={onAgain}>
              Спочатку
            </button>
            <button type="button" className={s.glass} onClick={onClose}>
              Закрити
            </button>
          </div>
        </>
      )}
      {!open && <p className={b.hint}>утримуй кристал</p>}
    </div>
  );
}

/** The dark itself: two slow lights that wander as the year goes on. */
function Backdrop({ at }: { at: number }) {
  return (
    <div aria-hidden="true" className={s.dark} style={vars({ '--at': at })}>
      <i />
      <i />
      <i />
    </div>
  );
}

export const plumYear: YearSkin = {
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
  seconds: { categories: 12, months: 12, product: 12, prices: 12, weekdays: 12, store: 12 },
  waits: ['cover', 'guess', 'biggest'],
  enter: () => 'lens',
  enterMs: 800,
  Backdrop,
};
