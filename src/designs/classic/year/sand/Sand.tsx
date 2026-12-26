import { useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react';
import { dateLabel, monthGenitive, monthLabel, monthOf, monthShort } from '../../../../data/dates';
import { formatMoney, formatMoneyWhole } from '../../../../data/money';
import { PERSON_MARK } from '../../people';
import dawn from '../../themes/backgrounds/1.webp';
import sunset from '../../themes/backgrounds/2.webp';
import beach from '../../themes/backgrounds/3.webp';
import noon from '../../themes/backgrounds/4.webp';
import dusk from '../../themes/backgrounds/5.webp';
import night from '../../themes/backgrounds/6.webp';
import b from '../base.module.css';
import {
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
  useMonth,
  vars,
  WEEKDAYS,
} from '../kit';
import type { SlideId } from '../../../../data/year';
import type { SlideProps, YearSkin } from '../YearShow';
import crystal from './art/crystal.webp';
import lotus from './art/lotus.webp';
import pearl from './art/pearl.webp';
import pearlBow from './art/pearl-bow.webp';
import s from './sand.module.css';

/** «Рік у грошах» in Sand & Dusk: the year as one day outdoors, from the sun you lift yourself to the stars you join. */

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

function Cover({ f }: SlideProps) {
  const done = useDone();
  const [p, setP] = useState(0);
  const [up, setUp] = useState(false);
  const from = useRef<number | null>(null);
  const rise = () => {
    if (up) return;
    setUp(true);
    setP(1);
    done();
  };
  return (
    <div
      className={`${b.page} ${s.cover}`}
      data-own={!up || undefined}
      data-up={up}
      style={vars({ '--p': p })}
      onPointerDown={(e: PointerEvent<HTMLDivElement>) => {
        from.current = e.clientY;
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e: PointerEvent<HTMLDivElement>) => {
        if (from.current === null || up) return;
        const v = Math.min(1, Math.max(0, (from.current - e.clientY) / (e.currentTarget.offsetHeight * 0.42)));
        setP(v);
        if (v === 1) rise();
      }}
      onPointerUp={() => {
        from.current = null;
        if (p > 0.55) rise();
        else if (!up) setP(0);
      }}
    >
      <div className={s.dark} aria-hidden="true" />
      <button
        type="button"
        data-play
        className={`${b.tap} ${s.sun}`}
        aria-label="Підняти сонце"
        disabled={up}
        onClick={(e) => e.detail === 0 && rise()}
      />
      <div className={s.coverText}>
        <p className={b.kicker}>{say(f, 'твій рік', 'твій рік', 'ваш рік')} — це один довгий день</p>
        <strong>{f.year}</strong>
        <h2 className={b.title}>рік у грошах</h2>
        <p className={b.small}>
          {dateLabel(f.from)} — {dateLabel(f.to)}
        </p>
      </div>
      {!up && <p className={b.hint}>↑ підніми сонце</p>}
    </div>
  );
}

function Numbers({ f }: SlideProps) {
  const part = f.income ? Math.min(1, f.spent / f.income) : 0.6;
  const [turn, setTurn] = useState(0);
  return (
    <div className={b.page}>
      <p className={b.kicker}>ранок. пісок уже сиплеться</p>
      <button
        type="button"
        data-own
        data-play
        className={`${b.tap} ${s.hourglass}`}
        style={{ ...vars({ '--part': part }), rotate: `${turn * 360}deg` }}
        aria-label="Перевернути годинник"
        onClick={() => setTurn((n) => n + 1)}
      >
        <span key={turn}>
          <i />
          <i />
          <i />
        </span>
      </button>
      <strong className={b.big}>
        <Money value={f.spent} delay={500} ms={2400} />
      </strong>
      <p className={b.small}>
        витекло за рік{f.income ? `, це ${Math.round((f.spent / f.income) * 100)}% доходу` : ''}
      </p>
      <Glass className={s.quad}>
        {f.income ? (
          <>
            <span>
              доходи<b>{formatMoneyWhole(f.income)}</b>
            </span>
            <span>
              лишилось<b>{formatMoneyWhole(f.income - f.spent)}</b>
            </span>
          </>
        ) : null}
        <span>
          покупок<b>{f.count}</b>
        </span>
        <span>
          щодня<b>{formatMoneyWhole(f.perDay)}</b>
        </span>
      </Glass>
    </div>
  );
}

function Guess({ f }: SlideProps) {
  const { cards, top, picked, right, pick } = useGuess(f);
  return (
    <div className={b.page}>
      <p className={b.kicker}>три перлини</p>
      <h2 className={b.title}>
        {picked === null
          ? 'Де сховалося найбільше?'
          : right
            ? say(f, 'Ти відчуваєш свій рік', 'Ти відчуваєш свій рік', 'Ви відчуваєте свій рік')
            : 'Море сховало інакше'}
      </h2>
      <div className={s.shells}>
        {cards.map((c, k) => (
          <button
            key={c.name}
            type="button"
            data-own={picked === null || undefined}
            data-play
            className={b.tap}
            data-open={picked !== null}
            data-top={picked !== null && c === top}
            disabled={picked !== null}
            style={vars({ '--i': k, '--size': picked === null ? 0.72 : 0.5 + 0.5 * Math.sqrt(c.share / top.share) })}
            onClick={() => pick(k)}
          >
            <span>
              <img src={pearl} alt="" />
              {picked !== null && <b>{c.share}%</b>}
            </span>
            <em style={{ fontSize: fit(longest(c.name), 4.8, 42, 1, 2.8) }}>{c.name}</em>
          </button>
        ))}
      </div>
      <p className={b.hint}>{picked === null ? 'обери перлину' : `${top.name}: ${formatMoneyWhole(top.amount)}`}</p>
    </div>
  );
}

function Categories({ f }: SlideProps) {
  const top = f.categories.slice(0, 5);
  return (
    <div className={`${b.page} ${s.dunes}`}>
      <p className={b.kicker}>дюни року</p>
      <h2 className={b.title}>найвища — {top[0].name.toLocaleLowerCase('uk')}</h2>
      {top.map((c, k) => (
        <div
          key={c.name}
          className={s.dune}
          data-side={k % 2 ? 'right' : 'left'}
          style={vars({
            '--h': `${30 + 34 * (1 - k / 4.6)}cqh`,
            '--i': k,
            '--w': `${64 + 56 * Math.sqrt(c.amount / top[0].amount)}cqw`,
          })}
        >
          <span>
            <b>{c.name}</b>
            {c.share}% · {formatMoneyWhole(c.amount)}
          </span>
        </div>
      ))}
    </div>
  );
}

function Months({ f }: SlideProps) {
  const { max, at, setAt, m, mark } = useMonth(f);
  const x = (k: number) => 14 + k * 29.3;
  const y = (v: number | null) => 180 - ((v ?? 0) / max) * 140;
  const pts = f.months.map((o, k) => [x(k), y(o.spent)] as const);
  // A smooth line: each piece bends level at its ends.
  const line = pts.reduce(
    (d, [px, py], k) =>
      k === 0 ? `M${px},${py}` : `${d}C${px - 14.6},${pts[k - 1][1]} ${px - 14.6},${py} ${px},${py}`,
    '',
  );
  // On past both edges of the screen, and down to the bottom.
  const sea = `${line}H360V262H-10V${pts[0][1]}Z`;
  const pickAt = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const k = Math.round((((e.clientX - r.left) / r.width) * 350 - 14) / 29.3);
    if (f.months[k]?.spent != null) setAt(k);
  };
  return (
    <div className={b.page}>
      <p className={b.kicker}>опівдні. хвиля за хвилею</p>
      <h2 className={b.title}>{monthLabel(m.month).replace(/ \d+$/, '')}</h2>
      <p className={s.monthSum} aria-live="polite">
        <strong>{formatMoneyWhole(m.spent ?? 0)}</strong>
        {mark}
      </p>
      <svg
        className={s.tide}
        viewBox="0 0 350 260"
        data-own
        onPointerDown={pickAt}
        onPointerMove={(e) => (e.buttons || e.pointerType === 'touch') && pickAt(e)}
      >
        <defs>
          <linearGradient id="sand-sea" x1="0" y1="0" x2="0" y2="1">
            <stop stopColor="#fff" stopOpacity=".9" />
            <stop offset=".12" stopColor="#8fc4c4" stopOpacity=".85" />
            <stop offset="1" stopColor="#1f5c6e" stopOpacity=".75" />
          </linearGradient>
        </defs>
        <g className={s.swell}>
          <path d={sea} transform="translate(0 16)" fill="#fff" opacity=".25" />
        </g>
        <path d={sea} fill="url(#sand-sea)" />
        <path d={line} className={s.crest} />
        {f.months.map((o, k) => (
          <text key={o.month} x={x(k)} y="250" data-on={k === at}>
            {monthShort(o.month)}
          </text>
        ))}
        <g style={{ transform: `translate(${pts[at][0]}px, ${pts[at][1]}px)` }} className={s.boat}>
          <g>
            <path d="M-17 -3Q0 9 17 -3L12 8Q0 13 -12 8Z" fill="#6b4632" />
            <path d="M0 -44V-3" stroke="#6b4632" strokeWidth="2" />
            <path d="M2 -42Q20 -22 14 -7H2Z" fill="#fff8ec" />
            <path d="M-2 -36Q-14 -20 -11 -7H-2Z" fill="#e9b9a2" />
          </g>
        </g>
      </svg>
      <p className={b.hint}>веди човен хвилями</p>
    </div>
  );
}

function TopDay({ f }: SlideProps) {
  const d = f.topDay!;
  const [spin, setSpin] = useState(0);
  return (
    <div className={b.page}>
      <div className={s.prism} aria-hidden="true" />
      <button
        type="button"
        data-own
        data-play
        className={`${b.tap} ${s.crystal}`}
        aria-label="Повернути кристал"
        onClick={() => setSpin((n) => n + 1)}
      >
        <img src={crystal} alt="" style={{ transform: `rotateY(${spin * 180}deg)` }} />
      </button>
      <p className={b.kicker}>найяскравіший день</p>
      <h2 className={b.title}>
        {Number(d.date.slice(8))} {monthGenitive(monthOf(d.date))}
      </h2>
      <strong className={b.big}>
        <Money value={d.amount} delay={600} />
      </strong>
      <Glass className={s.sheet}>
        <ul className={b.list}>
          {d.items.slice(0, 4).map((x, k) => (
            <li key={k} style={vars({ '--i': k })}>
              <span>{x.name}</span>
              <span>{formatMoneyWhole(x.amount)}</span>
            </li>
          ))}
        </ul>
      </Glass>
    </div>
  );
}

/** Dry sand over what is written beneath. */
function sandOver(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#ecd3ae');
  g.addColorStop(1, '#d3b086');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  for (let k = 0; k < 5200; k++) {
    ctx.fillStyle = k % 2 ? 'rgba(255,246,226,.5)' : 'rgba(128,88,52,.32)';
    ctx.fillRect(noise(k) * w, noise(k + 9000) * h, 2, 2);
  }
  ctx.strokeStyle = 'rgba(130,90,55,.2)';
  ctx.lineWidth = h * 0.014;
  for (let k = 0; k < 7; k++) {
    ctx.beginPath();
    for (let x = 0; x <= w; x += 12) ctx.lineTo(x, h * (0.12 + k * 0.135) + Math.sin(x / (w * 0.09) + k) * h * 0.022);
    ctx.stroke();
  }
}

function Biggest({ f }: SlideProps) {
  const done = useDone();
  const [clear, setClear] = useState(false);
  const x = f.biggest!;
  return (
    <div className={b.page}>
      <p className={b.kicker}>найбільша знахідка року</p>
      <h2 className={b.title} style={{ fontSize: fit(x.name, 11, 130, 2) }}>
        {x.name}
      </h2>
      <p className={b.small}>
        {x.category} · {dateLabel(x.date)}
      </p>
      <div className={s.beach}>
        <strong>{formatMoneyWhole(x.amount)}</strong>
        <Scratch
          className={s.cover2}
          label="Розгребти пісок"
          paint={sandOver}
          onClear={() => {
            setClear(true);
            done();
          }}
        />
        {clear && (
          <Burst n={20} reach={90}>
            {(k) => <img src={pearl} alt="" style={{ width: `${2.4 + noise(k) * 5}cqw` }} />}
          </Burst>
        )}
      </div>
      <p className={b.hint}>{clear ? 'скарб знайдено' : 'розгреби пісок'}</p>
    </div>
  );
}

/** The lit part of a moon, `full` from 0 to 1. */
function moonPath(full: number): string {
  const r = 46;
  const k = (1 - 2 * full) * r;
  return `M0,${-r}A${r},${r} 0 0 1 0,${r}A${Math.abs(k)},${r} 0 0 ${k > 0 ? 0 : 1} 0,${-r}Z`;
}

function Weekdays({ f }: SlideProps) {
  const max = Math.max(1, ...f.weekdays);
  const top = f.weekdays.indexOf(max);
  const [at, setAt] = useState(top);
  return (
    <div className={b.page}>
      <p className={b.kicker}>фази тижня</p>
      <h2 className={b.title}>{at === top ? `повня — ${WEEKDAYS[top]}` : WEEKDAYS[at]}</h2>
      <p className={s.monthSum} aria-live="polite">
        <strong>{formatMoneyWhole(f.weekdays[at])}</strong>у середньому за день
      </p>
      <div className={s.moons} data-own>
        {f.weekdays.map((v, k) => (
          <button
            key={k}
            type="button"
            className={b.tap}
            data-on={k === at}
            style={vars({ '--i': k })}
            aria-label={`${WEEKDAYS[k]}: ${formatMoneyWhole(v)}`}
            onClick={() => setAt(k)}
          >
            <svg viewBox="-50 -50 100 100">
              <circle r="46" fill="rgba(255,255,255,.14)" />
              <path d={moonPath(v / max)} fill="#fff3da" />
            </svg>
            {['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'нд'][k]}
          </button>
        ))}
      </div>
      <p className={b.hint}>торкнись місяця</p>
    </div>
  );
}

function Quiet({ f }: SlideProps) {
  const q = f.quiet!;
  return (
    <div className={b.page}>
      <div className={s.breath}>
        <i />
        <i />
        <i />
        <strong>{q.run}</strong>
        <span aria-hidden="true">
          <b>вдих</b>
          <b>видих</b>
        </span>
      </div>
      <h2 className={b.title}>{plural(q.run, 'день', 'дні', 'днів').replace(/^\d+ /, '')} спокою поспіль</h2>
      <p className={b.small}>
        {dateLabel(q.from)} — {dateLabel(q.to)}
        <br />
        усього за рік днів без витрат: {q.days}
      </p>
      <img src={lotus} alt="" className={s.floatLotus} />
    </div>
  );
}

function Store({ f }: SlideProps) {
  const [x, ...rest] = f.stores;
  const n = Math.min(14, x.visits);
  return (
    <div className={`${b.page} ${s.shore}`}>
      <div aria-hidden="true" className={s.steps}>
        {Array.from({ length: n }, (_, k) => (
          <i
            key={k}
            data-left={k % 2 === 0}
            style={vars({
              '--x': `${50 + Math.sin(k * 0.62) * 24 + (k % 2 ? 5 : -5)}%`,
              '--y': `${98 - (k / n) * 62}%`,
              '--s': 1.15 - (k / n) * 0.55,
              '--i': k,
            })}
          />
        ))}
        <b />
      </div>
      <div className={s.storeText}>
        <p className={b.kicker}>стежка, яку {say(f, 'ти протоптала', 'ти протоптав', 'ви протоптали')}</p>
        <h2 className={b.title} style={{ fontSize: fit(x.name, 16, 125) }}>
          {x.name}
        </h2>
        <p className={s.monthSum}>
          <strong>{plural(x.visits, 'раз', 'рази', 'разів')}</strong>
          {formatMoneyWhole(x.amount)} за рік
        </p>
        {rest.length > 0 && (
          <p className={b.small}>
            інші стежки:{' '}
            {rest
              .slice(0, 2)
              .map((r) => `${r.name} ${r.visits}`)
              .join(' · ')}
          </p>
        )}
      </div>
    </div>
  );
}

function Product({ f }: SlideProps) {
  const [x, ...rest] = f.products;
  const [more, setMore] = useState(0);
  return (
    <div className={b.page}>
      <p className={b.kicker}>розквітло найчастіше</p>
      <button
        type="button"
        data-own
        data-play
        className={`${b.tap} ${s.lotus}`}
        aria-label="Пустити лотос"
        onClick={() => setMore((n) => n + 1)}
      >
        <img src={lotus} alt="" />
        {Array.from({ length: Math.min(more, 12) }, (_, k) => (
          <img
            key={k}
            src={lotus}
            alt=""
            className={s.gone}
            style={vars({ '--x': `${noise(k + 3) * 110 - 55}cqw`, '--s': 0.25 + noise(k) * 0.3 })}
          />
        ))}
      </button>
      <h2 className={b.title} style={{ fontSize: fit(x.name, 13, 130, 2) }}>
        {x.name}
      </h2>
      <p className={s.monthSum}>
        <strong>×{x.times}</strong>
        продукт року, разом {formatMoneyWhole(x.spent)}
      </p>
      {rest.length > 0 && (
        <Glass className={s.quad}>
          {rest.slice(0, 2).map((r) => (
            <span key={r.name}>
              {r.name}
              <b>×{r.times}</b>
            </span>
          ))}
        </Glass>
      )}
      <p className={b.hint}>пусти лотос за вітром</p>
    </div>
  );
}

function Prices({ f }: SlideProps) {
  const max = Math.max(...f.dearer.map((p) => p.change));
  const [loop, setLoop] = useState<Record<number, number>>({});
  return (
    <div className={`${b.page} ${s.kitesPage}`}>
      <p className={b.kicker}>здійнявся вітер</p>
      <h2 className={b.title}>ціни пішли в небо</h2>
      <div className={s.kites}>
        {f.dearer.map((p, k) => (
          <button
            key={p.name}
            type="button"
            data-own
            data-play
            className={`${b.tap} ${s.kite}`}
            style={vars({ '--i': k, '--up': p.change / max })}
            aria-label={`${p.name}: +${p.change}%`}
            onClick={() => setLoop((o) => ({ ...o, [k]: (o[k] ?? 0) + 1 }))}
          >
            <svg viewBox="-60 -70 120 240" key={loop[k] ?? 0} data-loop={(loop[k] ?? 0) > 0}>
              <path d="M0 62Q22 92 -4 118T6 168" className={s.tail} />
              <path d="M0 -66L46 -8L0 62L-46 -8Z" fill={['#c9705c', '#e0a458', '#6f8f86'][k]} />
              <path d="M0 -66L46 -8H-46Z" fill="#fff" opacity=".28" />
              <path d="M0 -66V62M-46 -8H46" stroke="#fff" strokeWidth="2" opacity=".7" />
              <text y="4">+{p.change}%</text>
            </svg>
            <Glass>
              <b style={{ fontSize: fit(longest(p.name), 4.2, 36, 1, 2.8) }}>{p.name}</b>
              {formatMoney(p.first)} →<br />
              {formatMoney(p.last)}/{PER[p.unit]}
            </Glass>
          </button>
        ))}
      </div>
      {f.cheaper && (
        <p className={b.small}>
          а {f.cheaper.name.toLocaleLowerCase('uk')} сіли на {Math.abs(f.cheaper.change)}% нижче
        </p>
      )}
      <p className={b.hint}>смикни за нитку</p>
    </div>
  );
}

function Recurring({ f }: SlideProps) {
  const list = f.recurring.slice(0, 5);
  return (
    <div className={b.page}>
      <img src={pearlBow} alt="" className={s.pearlBow} />
      <p className={b.kicker}>вертається, як приплив</p>
      <strong className={b.big}>
        <Money value={f.recurring.reduce((a, r) => a + r.total, 0)} delay={500} />
      </strong>
      <p className={b.small}>за рік на те, що приходить щомісяця</p>
      <div className={s.waves}>
        {list.map((r, k) => (
          <div key={r.name} style={vars({ '--i': k })}>
            <b>{r.name}</b>
            <span>
              {formatMoneyWhole(r.amount)} × {r.months}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function Two({ f }: SlideProps) {
  const t = f.two!;
  const her = t.her + t.his ? Math.round((t.her / (t.her + t.his)) * 100) : 50;
  return (
    <div className={b.page}>
      <p className={b.kicker}>сутінки на двох</p>
      <div className={s.scales} style={vars({ '--tilt': `${(50 - her) * 0.32}deg` })}>
        <div>
          <span style={vars({ '--w': `${20 + her * 0.24}cqw` })}>
            <img src={pearl} alt="" />
            <b>
              {PERSON_MARK.her} {her}%
            </b>
          </span>
          <span style={vars({ '--w': `${20 + (100 - her) * 0.24}cqw` })}>
            <img src={pearl} alt="" />
            <b>
              {PERSON_MARK.his} {100 - her}%
            </b>
          </span>
        </div>
        <i />
      </div>
      <strong className={b.big}>
        <Money value={t.her + t.his} delay={800} />
      </strong>
      <p className={b.small}>
        {plural(t.count, 'спільна витрата', 'спільні витрати', 'спільних витрат')} на одному березі
      </p>
      <Glass className={s.quad}>
        <span>
          {PERSON_MARK.her} заплатила<b>{formatMoneyWhole(t.her)}</b>
        </span>
        <span>
          {PERSON_MARK.his} заплатив<b>{formatMoneyWhole(t.his)}</b>
        </span>
        {t.repaidCount > 0 && (
          <span>
            Боргів повернено<b>{t.repaidCount}</b>
          </span>
        )}
        {t.repaidCount > 0 && (
          <span>
            на суму<b>{formatMoneyWhole(t.repaid)}</b>
          </span>
        )}
      </Glass>
    </div>
  );
}

const SKY = [
  [16, 30],
  [34, 17],
  [52, 27],
  [71, 14],
  [86, 32],
  [66, 46],
];

function Finale({ f, onAgain, onClose }: SlideProps) {
  const [lit, setLit] = useState(0);
  const open = lit === SKY.length;
  const c = characterOf(f);
  return (
    <div className={`${b.page} ${s.finale}`}>
      <div className={s.shooting} aria-hidden="true">
        <i />
        <i />
      </div>
      <svg className={s.sky} viewBox="0 0 100 60" data-open={open}>
        {SKY.slice(1).map(([x, y], k) => (
          <line key={k} x1={SKY[k][0]} y1={SKY[k][1]} x2={x} y2={y} data-on={lit > k + 1} />
        ))}
        {open && <line x1={SKY[5][0]} y1={SKY[5][1]} x2={SKY[2][0]} y2={SKY[2][1]} data-on />}
      </svg>
      {SKY.map(([x, y], k) => (
        <button
          key={k}
          type="button"
          data-own={!open || undefined}
          data-play={k === lit || undefined}
          className={`${b.tap} ${s.star}`}
          data-lit={k < lit}
          data-next={k === lit}
          disabled={k !== lit}
          aria-label={`Зірка ${k + 1}`}
          style={{ left: `${x}%`, top: `calc(11cqh + ${y}cqw)` }}
          onClick={() => setLit(k + 1)}
        >
          <i />
        </button>
      ))}
      {open ? (
        <div className={s.reveal}>
          <p className={b.kicker}>{say(f, 'твоє сузір’я', 'твоє сузір’я', 'ваше сузір’я')}</p>
          <h2 className={b.title} style={{ fontSize: fit(longest(c.name), 13, 125) }}>
            {c.name}
          </h2>
          <p className={b.small}>{c.why}</p>
          <Glass className={s.bye}>
            {f.year} минув. {formatMoneyWhole(f.spent)}, {plural(f.count, 'покупка', 'покупки', 'покупок')} і один
            довгий день. На добраніч.
          </Glass>
          <div className={s.actions} data-own>
            <button type="button" onClick={onAgain}>
              ще раз світанок
            </button>
            <button type="button" onClick={onClose}>
              закрити
            </button>
          </div>
        </div>
      ) : (
        <p className={b.hint}>
          з’єднай зорі: {lit} з {SKY.length}
        </p>
      )}
    </div>
  );
}

const DAY = [dawn, noon, beach, sunset, dusk, night];

/** The same day behind every slide: one view melts into the next as the sun goes over and the moon comes up. */
function Backdrop({ id, at }: { id: SlideId; at: number }) {
  const now = Math.min(DAY.length - 1, Math.floor(at * DAY.length));
  return (
    <div aria-hidden="true" className={s.world} style={vars({ '--at': at })}>
      {DAY.map((src, k) => (
        // Only the view shown and its neighbours are loaded.
        <i
          key={k}
          data-on={k === now}
          style={Math.abs(k - now) < 2 ? { backgroundImage: `url("${src}")` } : undefined}
        />
      ))}
      <b data-night={at > 0.78} />
      <span />
      <em data-on={id === 'finale'} />
    </div>
  );
}

function Overlay() {
  return (
    <div aria-hidden="true" className={s.dust}>
      {Array.from({ length: 16 }, (_, k) => (
        <i
          key={k}
          style={{
            left: `${noise(k + 5) * 100}%`,
            top: `${noise(k + 25) * 100}%`,
            width: `${0.5 + noise(k + 45) * 1.1}cqw`,
            animationDuration: `${8 + noise(k + 65) * 10}s`,
            animationDelay: `${noise(k + 85) * -18}s`,
          }}
        />
      ))}
    </div>
  );
}

export const sandYear: YearSkin = {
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
  seconds: { months: 13, weekdays: 12, product: 12, prices: 12, quiet: 12 },
  waits: ['cover', 'guess', 'biggest'],
  enter: () => 'mist',
  enterMs: 1100,
  Backdrop,
  Overlay,
};
