import { useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { dateLabel, monthGenitive, monthLabel, monthOf, monthShort } from '../../../../data/dates';
import { formatMoney, formatMoneyWhole } from '../../../../data/money';
import { PERSON_MARK } from '../../people';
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
  useDone,
  useGuess,
  useHold,
  useMonth,
  vars,
  WEEKDAYS,
} from '../kit';
import type { SlideProps, YearSkin } from '../YearShow';
import bow from './art/bow.webp';
import bowDrawn from './art/bow-drawn.webp';
import bunny from './art/bunny.webp';
import butterfly from './art/butterfly.webp';
import frame from './art/frame.webp';
import heart from './art/heart.webp';
import letter from './art/letter.webp';
import seal from './art/seal.webp';
import s from './classic.module.css';

/** «Рік у грошах» in Classic: a keepsake album of ribbons, letters, a garden and a cake. */

/** Petals, hearts and bows falling past. */
function Petals({ n = 12, seed = 0 }: { n?: number; seed?: number }) {
  return (
    <div aria-hidden="true" className={s.petals}>
      {Array.from({ length: n }, (_, k) => (
        <i
          key={k}
          data-kind={k % 3}
          style={{
            left: `${noise(seed + k) * 100}%`,
            width: `${2.6 + noise(seed + k + 30) * 3.4}cqw`,
            animationDuration: `${8 + noise(seed + k + 60) * 8}s`,
            animationDelay: `${noise(seed + k + 90) * -16}s`,
          }}
        />
      ))}
    </div>
  );
}

const Fly = ({ className = '', style }: { className?: string; style?: CSSProperties }) => (
  <img src={butterfly} alt="" className={`${s.fly} ${className}`} style={style} />
);

function Cover({ f }: SlideProps) {
  const done = useDone();
  const [open, setOpen] = useState(false);
  return (
    <div className={`${b.page} ${s.stripes} ${s.cover}`} data-open={open}>
      <Petals />
      <div className={s.card}>
        <img src={bowDrawn} alt="" />
        <p className={b.kicker}>{say(f, 'її альбом', 'його альбом', 'наш альбом')}</p>
        <h2 className={s.hand}>Рік у грошах</h2>
        <strong>{f.year}</strong>
        <p className={b.small}>
          {dateLabel(f.from)} — {dateLabel(f.to)}
        </p>
      </div>
      <button
        type="button"
        data-own={!open || undefined}
        data-play
        className={`${b.tap} ${s.envelope}`}
        aria-label="Розкрити лист"
        disabled={open}
        onClick={() => {
          setOpen(true);
          done();
        }}
      >
        <img src={letter} alt="" />
      </button>
      {open && (
        <Burst n={20} reach={90}>
          {(k) => <img src={k % 3 ? heart : bow} alt="" style={{ width: `${5 + noise(k) * 7}cqw` }} />}
        </Burst>
      )}
      {!open && <p className={b.hint}>тобі лист: торкнись печатки</p>}
      <Fly className={s.coverFly} />
    </div>
  );
}

function Numbers({ f }: SlideProps) {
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
    <div className={`${b.page} ${s.paper}`}>
      <Petals seed={8} n={8} />
      <div className={s.portrait}>
        <img src={frame} alt="" />
        <p className={b.kicker}>за рік витрачено</p>
        <strong className={b.big} style={{ fontSize: '11.5cqw' }}>
          <Money value={f.spent} delay={600} ms={2200} />
        </strong>
      </div>
      <img src={bow} alt="" className={s.bigBow} />
      <ul className={s.tags}>
        {rows.map(([k, v], n) => (
          <li key={k} style={vars({ '--i': n })}>
            <small>{k}</small>
            <b>{v}</b>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Guess({ f }: SlideProps) {
  const { cards, top, picked, right, pick } = useGuess(f);
  return (
    <div className={`${b.page} ${s.stripes}`}>
      <h2 className={b.title}>
        {picked === null
          ? 'У якій коробці найбільше?'
          : right
            ? say(f, 'Ти знаєш себе!', 'Ти знаєш себе!', 'Ви знаєте себе!')
            : 'Ой! Не та коробка'}
      </h2>
      <div className={s.gifts}>
        {cards.map((c, k) => (
          <button
            key={c.name}
            type="button"
            data-own={picked === null || undefined}
            data-play
            className={`${b.tap} ${s.gift}`}
            data-open={picked !== null}
            data-top={picked !== null && c === top}
            style={vars({ '--i': k, '--wait': `${picked === null ? 0 : Math.abs(k - picked) * 0.35}s` })}
            disabled={picked !== null}
            onClick={() => pick(k)}
          >
            <span className={s.inside}>
              <b>{c.share}%</b>
              {formatMoneyWhole(c.amount)}
            </span>
            <span className={s.lid}>
              <img src={bow} alt="" />
            </span>
            <span className={s.box}>
              <b style={{ fontSize: fit(longest(c.name), 5.2, 38, 1, 2.8) }}>{c.name}</b>
            </span>
          </button>
        ))}
      </div>
      <p className={b.hint}>{picked === null ? 'розв’яжи бант' : `${top.name}: ${top.share}% усіх витрат`}</p>
    </div>
  );
}

function Categories({ f }: SlideProps) {
  const top = f.categories.slice(0, 5);
  const [lit, setLit] = useState(true);
  return (
    <div className={`${b.page} ${s.paper} ${s.cakePage}`}>
      <p className={b.kicker}>торт року</p>
      <h2 className={b.title}>{top[0].name} — основа всього</h2>
      <div className={s.cake}>
        <button
          type="button"
          data-own
          data-play
          className={`${b.tap} ${s.wick}`}
          data-lit={lit}
          aria-label="Задути свічку"
          onClick={() => setLit(!lit)}
        >
          <i />
        </button>
        {[...top].reverse().map((c, k) => (
          <div
            key={c.name}
            className={s.tier}
            data-tone={k % 3}
            style={vars({ '--w': `${42 + 50 * Math.sqrt(c.amount / top[0].amount)}%`, '--i': top.length - 1 - k })}
          >
            <b style={{ fontSize: fit(c.name, 4.6, 58, 1, 2.8) }}>{c.name}</b>
            <span>
              {c.share}% · {formatMoneyWhole(c.amount)}
            </span>
          </div>
        ))}
        <div className={s.plate} />
      </div>
      <p className={b.hint}>{lit ? 'задуй свічку' : 'загадай бажання'}</p>
    </div>
  );
}

function Months({ f }: SlideProps) {
  const { max, at, setAt, m, mark } = useMonth(f);
  return (
    <div className={`${b.page} ${s.garden}`}>
      <p className={b.kicker}>сад на дванадцять місяців</p>
      <h2 className={s.hand} style={{ textTransform: 'capitalize' }}>
        {monthLabel(m.month).replace(/ \d+$/, '')}
      </h2>
      <p className={s.monthSum} aria-live="polite">
        <strong>{formatMoneyWhole(m.spent ?? 0)}</strong> {mark}
      </p>
      <div className={s.beds} data-own>
        <Fly
          className={s.gardenFly}
          style={{ left: `${((at + 0.5) / 12) * 100}%`, bottom: `${14 + ((m.spent ?? 0) / max) * 62}%` }}
        />
        {f.months.map((x, k) => (
          <button
            key={x.month}
            type="button"
            className={`${b.tap} ${s.flower}`}
            data-on={k === at}
            data-tone={k % 4}
            disabled={x.spent === null}
            aria-label={`${monthLabel(x.month)}: ${formatMoneyWhole(x.spent ?? 0)}`}
            style={vars({ '--h': 0.12 + 0.88 * ((x.spent ?? 0) / max), '--i': k })}
            onClick={() => setAt(k)}
          >
            <span className={s.stem}>
              <i className={s.bloom} />
            </span>
            <small>{monthShort(x.month)}</small>
          </button>
        ))}
      </div>
      <p className={b.hint}>торкнись квітки</p>
    </div>
  );
}

function TopDay({ f }: SlideProps) {
  const d = f.topDay!;
  return (
    <div className={`${b.page} ${s.paper}`}>
      <Petals seed={33} n={7} />
      <p className={`${b.kicker} ${s.kicker6}`}>дорогий щоденнику…</p>
      <article className={s.diary}>
        <i className={s.tape} />
        <h2 className={s.hand}>
          {Number(d.date.slice(8))} {monthGenitive(monthOf(d.date))}
        </h2>
        <p>сьогодні {say(f, 'я витратила', 'я витратив', 'ми витратили')} найбільше за весь рік:</p>
        <strong>
          <Money value={d.amount} delay={600} />
        </strong>
        <ul className={b.list}>
          {d.items.slice(0, 4).map((x, k) => (
            <li key={k} style={vars({ '--i': k })}>
              <span>♡ {x.name}</span>
              <span>{formatMoneyWhole(x.amount)}</span>
            </li>
          ))}
        </ul>
        <p>{d.items.length > 4 ? `…і ще ${d.items.length - 4}. ` : ''}Ні про що не шкодую.</p>
      </article>
      <img src={heart} alt="" className={s.beat} />
    </div>
  );
}

function Biggest({ f }: SlideProps) {
  const done = useDone();
  const [pull, setPull] = useState(0);
  const [open, setOpen] = useState(false);
  const from = useRef<number | null>(null);
  const x = f.biggest!;
  const untie = () => {
    if (open) return;
    setOpen(true);
    done();
  };
  return (
    <div className={`${b.page} ${s.stripes} ${s.biggest}`} data-open={open}>
      <p className={b.kicker}>найбільша покупка року</p>
      <h2 className={b.title} style={{ fontSize: fit(x.name, 11, 130, 2) }}>
        {x.name}
      </h2>
      <p className={b.small}>
        {x.category} · {dateLabel(x.date)}
      </p>
      <div className={s.present}>
        <strong>{formatMoneyWhole(x.amount)}</strong>
        <i className={s.wrapL} />
        <i className={s.wrapR} />
        <button
          type="button"
          data-own={!open || undefined}
          data-play
          className={`${b.tap} ${s.knot}`}
          aria-label="Розв’язати бант"
          style={vars({ '--pull': pull })}
          onClick={untie}
          onPointerDown={(e: PointerEvent<HTMLButtonElement>) => {
            from.current = e.clientY;
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e: PointerEvent<HTMLButtonElement>) => {
            if (from.current === null || open) return;
            const p = Math.min(1, Math.max(0, (e.clientY - from.current) / (e.currentTarget.offsetHeight * 0.5)));
            setPull(p);
            if (p === 1) untie();
          }}
          onPointerUp={() => {
            from.current = null;
            setPull(0);
          }}
        >
          <img src={bow} alt="" />
        </button>
        {open && (
          <Burst n={18} reach={80}>
            {(k) => <i className={s.confetti} data-kind={k % 4} />}
          </Burst>
        )}
      </div>
      <p className={b.hint}>{open ? 'сюрприз!' : 'потягни бант униз'}</p>
    </div>
  );
}

function Weekdays({ f }: SlideProps) {
  const max = Math.max(1, ...f.weekdays);
  const top = f.weekdays.indexOf(max);
  const [at, setAt] = useState(top);
  return (
    <div className={`${b.page} ${s.paper}`}>
      <p className={b.kicker}>серце тижня</p>
      <h2 className={b.title}>{at === top ? `Найповніше — ${WEEKDAYS[top]}` : WEEKDAYS[at]}</h2>
      <p className={s.monthSum} aria-live="polite">
        <strong>{formatMoneyWhole(f.weekdays[at])}</strong> у середньому за день
      </p>
      <div className={s.week} data-own>
        {f.weekdays.map((v, k) => (
          <button
            key={k}
            type="button"
            className={`${b.tap} ${s.jar}`}
            data-on={k === at}
            aria-label={`${WEEKDAYS[k]}: ${formatMoneyWhole(v)}`}
            style={vars({ '--level': v / max, '--i': k, '--src': `url("${heart}")` })}
            onClick={() => setAt(k)}
          >
            <span>
              <i />
              <img src={heart} alt="" />
            </span>
            {['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'нд'][k]}
          </button>
        ))}
      </div>
      <p className={b.hint}>торкнись серця</p>
    </div>
  );
}

function Quiet({ f }: SlideProps) {
  const q = f.quiet!;
  const [hop, setHop] = useState(0);
  return (
    <div className={`${b.page} ${s.night}`}>
      <div className={s.moon} aria-hidden="true" />
      <p className={b.kicker}>тихо-тихо…</p>
      <strong className={s.huge}>{q.run}</strong>
      <h2 className={b.title}>{plural(q.run, 'день', 'дні', 'днів').replace(/^\d+ /, '')} гаманець спав</h2>
      <p className={b.small}>
        {dateLabel(q.from)} — {dateLabel(q.to)}. А всього без витрат минуло {plural(q.days, 'день', 'дні', 'днів')}
      </p>
      <button
        type="button"
        data-own
        data-play
        className={`${b.tap} ${s.bunny}`}
        aria-label="Розбудити зайчика"
        onClick={() => setHop((n) => n + 1)}
      >
        <img key={hop} src={bunny} alt="" data-hop={hop > 0} />
        <span aria-hidden="true">{hop ? ['ой!', '♡', 'шшш', 'морква?'][hop % 4] : 'z z z'}</span>
      </button>
      <div className={s.hills} aria-hidden="true" />
    </div>
  );
}

function Store({ f }: SlideProps) {
  const [x, ...rest] = f.stores;
  const [open, setOpen] = useState(false);
  return (
    <div className={`${b.page} ${s.street}`}>
      <Petals seed={51} n={8} />
      <p className={b.kicker}>улюблена крамничка</p>
      <div className={s.shop} data-open={open}>
        <div className={s.sign}>
          <h2 style={{ fontSize: fit(x.name, 11, 92) }}>{x.name}</h2>
        </div>
        <div className={s.awning} />
        <div className={s.front}>
          <span className={s.window}>
            <b>{x.visits}</b>
            {plural(x.visits, 'візит', 'візити', 'візитів').replace(/^\d+ /, '')}
          </span>
          <button
            type="button"
            data-own
            data-play
            className={`${b.tap} ${s.door}`}
            aria-label="Відчинити двері"
            onClick={() => setOpen(!open)}
          >
            <span>
              тут лишилось
              <b>{formatMoneyWhole(x.amount)}</b>
            </span>
            <i>{open ? '' : 'відчинено'}</i>
          </button>
        </div>
        {open && (
          <Burst n={12} reach={60}>
            {() => <img src={heart} alt="" style={{ width: '7cqw' }} />}
          </Burst>
        )}
      </div>
      {rest.length > 0 && (
        <p className={b.small}>
          сусіди:{' '}
          {rest
            .slice(0, 2)
            .map((r) => `${r.name} (${r.visits})`)
            .join(', ')}
        </p>
      )}
      <p className={b.hint}>відчини двері</p>
    </div>
  );
}

function Product({ f }: SlideProps) {
  const [x, ...rest] = f.products;
  const [turn, setTurn] = useState(0);
  return (
    <div className={`${b.page} ${s.stripes}`}>
      <Petals seed={64} n={9} />
      <p className={b.kicker}>перше місце</p>
      <button
        type="button"
        data-own
        data-play
        className={`${b.tap} ${s.rosette}`}
        aria-label="Крутнути нагороду"
        onClick={() => setTurn((n) => n + 1)}
      >
        <i style={{ rotate: `${turn * 72}deg` }} />
        <span>
          <small>продукт року</small>
          <b style={{ fontSize: fit(longest(x.name), 9.5, 62, 1, 4) }}>{x.name}</b>
          <em>×{x.times}</em>
        </span>
      </button>
      <p className={b.small}>
        {plural(x.times, 'раз', 'рази', 'разів')} у кошику, разом на {formatMoneyWhole(x.spent)}
      </p>
      {rest.length > 0 && (
        <ol className={s.podium}>
          {rest.slice(0, 2).map((r, k) => (
            <li key={r.name} style={vars({ '--i': k })}>
              <b>{k + 2}</b>
              {r.name}
              <small>×{r.times}</small>
            </li>
          ))}
        </ol>
      )}
      <p className={b.hint}>крутни нагороду</p>
    </div>
  );
}

function Prices({ f }: SlideProps) {
  const max = Math.max(...f.dearer.map((p) => p.change));
  const [gone, setGone] = useState<ReadonlySet<number>>(new Set());
  return (
    <div className={`${b.page} ${s.sky}`}>
      <p className={b.kicker}>ціни пішли вгору</p>
      <h2 className={b.title}>Полетіли, як кульки</h2>
      <div className={s.air}>
        {f.dearer.map((p, k) => (
          <button
            key={p.name}
            type="button"
            data-own
            data-play
            className={`${b.tap} ${s.balloon}`}
            data-gone={gone.has(k)}
            aria-label={`${p.name}: +${p.change}%`}
            style={vars({ '--i': k, '--up': p.change / max })}
            onClick={() => setGone((o) => new Set(o).add(k))}
          >
            <img src={heart} alt="" />
            <strong>+{p.change}%</strong>
            <span>
              <b style={{ fontSize: fit(longest(p.name), 4, 32, 1, 2.6) }}>{p.name}</b>
              {formatMoney(p.first)} → {formatMoney(p.last)}/{PER[p.unit]}
            </span>
          </button>
        ))}
      </div>
      {f.cheaper && (
        <p className={b.small}>
          А {f.cheaper.name.toLocaleLowerCase('uk')} спустилися на {Math.abs(f.cheaper.change)}%
        </p>
      )}
      <p className={b.hint}>відпусти кульку</p>
    </div>
  );
}

function Recurring({ f }: SlideProps) {
  const list = f.recurring.slice(0, 5);
  return (
    <div className={`${b.page} ${s.paper}`}>
      <div className={s.bracelet} aria-hidden="true">
        {list.map((r, k) => (
          <span key={r.name} style={vars({ '--i': k, '--n': list.length })}>
            <img src={[heart, bow, butterfly, seal, heart][k]} alt="" />
          </span>
        ))}
      </div>
      <p className={b.kicker}>браслет звичок</p>
      <strong className={b.big}>
        <Money value={f.recurring.reduce((a, r) => a + r.total, 0)} delay={500} />
      </strong>
      <p className={b.small}>стільки за рік пішло на те, що повторюється щомісяця</p>
      <ul className={`${b.list} ${s.lined}`}>
        {list.map((r, k) => (
          <li key={r.name} style={vars({ '--i': k })}>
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
  const her = t.her + t.his ? Math.round((t.her / (t.her + t.his)) * 100) : 50;
  return (
    <div className={`${b.page} ${s.stripes}`}>
      <Petals seed={77} n={10} />
      <p className={b.kicker}>ми двоє</p>
      <div className={s.lovers} style={vars({ '--her': her / 100 })}>
        <span>
          <img src={heart} alt="" />
          <b>
            {PERSON_MARK.her} {her}%<small>{formatMoneyWhole(t.her)}</small>
          </b>
        </span>
        <span>
          <img src={heart} alt="" />
          <b>
            {PERSON_MARK.his} {100 - her}%<small>{formatMoneyWhole(t.his)}</small>
          </b>
        </span>
      </div>
      <strong className={b.big}>
        <Money value={t.her + t.his} delay={900} />
      </strong>
      <p className={b.small}>
        {plural(t.count, 'спільна витрата', 'спільні витрати', 'спільних витрат')} за рік
        {t.repaidCount > 0 && (
          <>
            <br />і {plural(t.repaidCount, 'повернений Борг', 'повернені Борги', 'повернених Боргів')} на{' '}
            {formatMoneyWhole(t.repaid)}
          </>
        )}
      </p>
    </div>
  );
}

function Finale({ f, onAgain, onClose }: SlideProps) {
  const [open, setOpen] = useState(false);
  const { p, hold } = useHold(1100, () => setOpen(true));
  const c = characterOf(f);
  return (
    <div className={`${b.page} ${s.stripes}`}>
      <Petals seed={90} n={16} />
      <article className={s.verdict} data-open={open}>
        <img src={bowDrawn} alt="" />
        <p className={b.kicker}>
          {say(f, 'твій грошовий характер', 'твій грошовий характер', 'ваш грошовий характер')}
        </p>
        <h2 className={s.hand} style={{ fontSize: fit(longest(c.name), 15, 125) }}>
          {open ? c.name : '. . .'}
        </h2>
        <p>{open ? c.why : 'Щоб дізнатися, постав печатку'}</p>
        <button
          type="button"
          data-play
          className={`${b.tap} ${s.seal}`}
          data-done={open}
          disabled={open}
          aria-label="Утримуй, щоб поставити печатку"
          {...hold}
        >
          <img
            src={seal}
            alt=""
            style={open ? undefined : { transform: `translateY(${-9 + p * 9}cqw) scale(${1.25 - p * 0.25})` }}
          />
        </button>
      </article>
      {open ? (
        <>
          <Burst n={26} reach={110}>
            {(k) => <img src={[heart, bow, butterfly][k % 3]} alt="" style={{ width: `${5 + noise(k) * 7}cqw` }} />}
          </Burst>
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
        <p className={b.hint}>утримуй печатку</p>
      )}
    </div>
  );
}

function Backdrop() {
  return <div aria-hidden="true" className={`${s.stripes} ${s.backdrop}`} />;
}

export const classicYear: YearSkin = {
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
  seconds: { months: 12, prices: 12, product: 12, weekdays: 12, store: 12 },
  waits: ['cover', 'guess', 'biggest'],
  enter: () => 'album',
  enterMs: 800,
  Backdrop,
};
