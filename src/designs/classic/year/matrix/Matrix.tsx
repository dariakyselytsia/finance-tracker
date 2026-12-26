import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { dateLabel, monthLabel, monthShort } from '../../../../data/dates';
import { formatMoney, formatMoneyWhole } from '../../../../data/money';
import type { SlideId } from '../../../../data/year';
import { PERSON_MARK } from '../../people';
import b from '../base.module.css';
import {
  Burst,
  characterOf,
  fit,
  longest,
  noise,
  PER,
  plural,
  say,
  Scratch,
  stillness,
  useDone,
  useGuess,
  useHold,
  useMonth,
  useProgress,
  vars,
  WEEKDAYS,
} from '../kit';
import type { SlideProps, YearSkin } from '../YearShow';
import s from './matrix.module.css';

/** «Рік у грошах» in Matrix: breaking into one's own year, from the fingerprint to the two pills. */

const GLYPHS = 'アカサタナハマヤラワ0123456789ЖЩЇҐ$#<>*+=/';
const glyph = (n: number) => GLYPHS[Math.floor(noise(n) * GLYPHS.length)];

/** Text that settles out of falling signs, letter by letter. */
function Decrypt({ text, delay = 0, ms = 1300 }: { text: string; delay?: number; ms?: number }) {
  const p = useProgress(ms, delay);
  const n = Math.floor(p * text.length + 0.001);
  const seed = Math.floor(p * 60);
  return (
    <span aria-label={text}>
      <span aria-hidden="true">
        {[...text].map((c, k) =>
          p === 1 || k < n || c === ' ' ? (
            c
          ) : (
            <i key={k} className={s.noise}>
              {glyph(k * 7 + seed)}
            </i>
          ),
        )}
      </span>
    </span>
  );
}

/** A command, typed. */
function Cmd({ children, delay = 0 }: { children: string; delay?: number }) {
  const p = useProgress(children.length * 38, delay);
  return (
    <p className={s.cmd}>
      <b>{'>'}</b> {children.slice(0, Math.round(p ** 0.5 * children.length))}
      <i />
    </p>
  );
}

const bar = (v: number, n = 12) =>
  '█'.repeat(Math.max(1, Math.round(v * n))) + '░'.repeat(n - Math.max(1, Math.round(v * n)));

const Term = ({ title, children, className = '' }: { title: string; children: ReactNode; className?: string }) => (
  <section className={`${s.term} ${className}`}>
    <header>
      <span>{title}</span>
      <i>[ :: ]</i>
    </header>
    {children}
  </section>
);

const FONT: Record<string, string[]> = {
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['01110', '10000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00001', '01110'],
};

/** A number made of lit cells. */
function Cells({ value, className = '' }: { value: number | string; className?: string }) {
  return (
    <div className={`${s.cells} ${className}`} role="img" aria-label={String(value)}>
      {[...String(value)].map((d, n) => (
        <span key={n}>
          {(FONT[d] ?? [])
            .join('')
            .split('')
            .map((on, k) => (
              <i key={k} data-on={on === '1'} style={{ animationDelay: `${0.2 + noise(n * 40 + k) * 0.9}s` }} />
            ))}
        </span>
      ))}
    </div>
  );
}

function Cover({ f }: SlideProps) {
  const done = useDone();
  const [open, setOpen] = useState(false);
  const { p, hold } = useHold(1500, () => {
    setOpen(true);
    done();
  });
  const log = ['пошук вразливостей', 'обхід совісті', 'злам гаманця', 'читання чеків', 'доступ надано'];
  return (
    <div className={b.page}>
      {!open ? (
        <>
          <Cmd>./рік_у_грошах --злам</Cmd>
          <button
            type="button"
            data-play
            className={`${b.tap} ${s.finger}`}
            aria-label="Приклади палець і тримай"
            {...hold}
          >
            <svg viewBox="-50 -60 100 120" style={vars({ '--p': p })}>
              {Array.from({ length: 8 }, (_, k) => {
                const r = 5 + k * 5.4;
                return (
                  <path
                    key={k}
                    pathLength="1"
                    d={`M${-r},${r * 0.9 + 4}V${r * 0.1}A${r},${r * 1.12} 0 0 1 ${r},${r * 0.1}V${r * 0.5 + 8}`}
                    data-on={p > k / 8}
                    transform={`rotate(${(k % 3) * 6 - 6})`}
                  />
                );
              })}
            </svg>
            <i style={{ top: `${p * 100}%` }} />
          </button>
          <ul className={s.log} aria-hidden="true">
            {log.map((x, k) => (
              <li key={x} data-on={p > k / log.length}>
                [{p > (k + 1) / log.length - 0.01 ? ' ok ' : p > k / log.length ? ' .. ' : '    '}] {x}
              </li>
            ))}
          </ul>
          <p className={b.hint}>приклади палець і тримай</p>
        </>
      ) : (
        <>
          <Cells value={f.year} className={s.coverCells} />
          <h2 className={`${b.title} ${s.glitch}`} data-text="РІК У ГРОШАХ">
            РІК У ГРОШАХ
          </h2>
          <p className={b.small}>
            <Decrypt text={`${dateLabel(f.from)} — ${dateLabel(f.to)}`} delay={600} />
          </p>
          <Cmd delay={1200}>{say(f, 'вітаю у твоїй матриці', 'вітаю у твоїй матриці', 'вітаю у вашій матриці')}</Cmd>
        </>
      )}
    </div>
  );
}

function Numbers({ f }: SlideProps) {
  const rows: [string, string][] = [
    ['витрачено', formatMoneyWhole(f.spent)],
    ...(f.income
      ? ([
          ['доходи', formatMoneyWhole(f.income)],
          ['лишилось', formatMoneyWhole(f.income - f.spent)],
        ] as [string, string][])
      : []),
    ['покупок', String(f.count)],
    ['щодня', formatMoneyWhole(f.perDay)],
    ['днів', String(f.days)],
  ];
  return (
    <div className={b.page}>
      <Cmd>{`cat рік_${f.year}.json`}</Cmd>
      <strong className={s.sum}>
        <Decrypt text={formatMoneyWhole(f.spent)} delay={700} ms={2200} />
      </strong>
      <Term title={`рік_${f.year}.json`}>
        <pre className={s.json}>
          {'{'}
          {rows.map(([k, v], n) => (
            <span key={k} style={vars({ '--i': n })}>
              <i>{n + 1}</i> &quot;{k}&quot;: <b>{v}</b>
              {n < rows.length - 1 ? ',' : ''}
            </span>
          ))}
          {'}'}
        </pre>
      </Term>
      {f.income ? (
        <p className={b.small}>
          [{bar(Math.min(1, f.spent / f.income), 20)}] {Math.round((f.spent / f.income) * 100)}% доходу
        </p>
      ) : null}
    </div>
  );
}

function Guess({ f }: SlideProps) {
  const { cards, top, picked, right, pick } = useGuess(f);
  return (
    <div className={b.page}>
      <Cmd>./вгадай --найбільше</Cmd>
      <h2 className={b.title}>Куди витекло найбільше?</h2>
      <div className={s.options}>
        {cards.map((c, k) => (
          <button
            key={c.name}
            type="button"
            data-own={picked === null || undefined}
            data-play
            data-picked={picked === k}
            data-top={picked !== null && c === top}
            disabled={picked !== null}
            style={vars({ '--i': k })}
            onClick={() => pick(k)}
          >
            <span>
              [{k + 1}] {c.name}
            </span>
            {picked !== null && (
              <em>
                <Decrypt text={`${bar(c.share / top.share)} ${c.share}%`} ms={900} delay={k * 150} />
              </em>
            )}
          </button>
        ))}
      </div>
      {picked !== null && (
        <strong className={s.verdict} data-ok={right}>
          {right ? 'ACCESS GRANTED' : 'ACCESS DENIED'}
        </strong>
      )}
      <p className={b.hint}>{picked === null ? 'введи відповідь' : `${top.name}: ${formatMoneyWhole(top.amount)}`}</p>
    </div>
  );
}

function Categories({ f }: SlideProps) {
  const top = f.categories.slice(0, 7);
  const [at, setAt] = useState(0);
  return (
    <div className={b.page}>
      <Cmd>top --витрати</Cmd>
      <Term title="процеси року">
        <ol className={s.top}>
          {top.map((c, k) => (
            <li key={c.name}>
              <button
                type="button"
                data-own
                data-play
                className={b.tap}
                data-on={k === at}
                style={vars({ '--i': k })}
                onClick={() => setAt(k)}
              >
                <span>{c.name}</span>
                <b>{c.share}%</b>
                <em>
                  <Decrypt text={bar(c.amount / top[0].amount, 22)} delay={300 + k * 160} ms={800} />
                </em>
              </button>
            </li>
          ))}
        </ol>
      </Term>
      <p className={s.detail} aria-live="polite" key={at}>
        PID {1000 + at * 37} · {top[at].name}
        <b>
          <Decrypt text={formatMoneyWhole(top[at].amount)} ms={600} />
        </b>
      </p>
      <p className={b.hint}>торкнись процесу</p>
    </div>
  );
}

function Months({ f }: SlideProps) {
  const { max, at, setAt, m, mark } = useMonth(f);
  return (
    <div className={`${b.page} ${s.cityPage}`}>
      <Cmd>{`render місто --${f.year}`}</Cmd>
      <h2 className={b.title} key={at}>
        <Decrypt text={monthLabel(m.month).replace(/ \d+$/, '')} ms={500} />
      </h2>
      <p className={s.detail} aria-live="polite">
        <b>{formatMoneyWhole(m.spent ?? 0)}</b>
        {mark}
      </p>
      <div className={s.city} data-own>
        <i className={s.floor} aria-hidden="true" />
        {f.months.map((x, k) => (
          <button
            key={x.month}
            type="button"
            className={b.tap}
            data-on={k === at}
            disabled={x.spent === null}
            aria-label={`${monthLabel(x.month)}: ${formatMoneyWhole(x.spent ?? 0)}`}
            style={vars({ '--h': 0.08 + 0.92 * ((x.spent ?? 0) / max), '--i': k })}
            onClick={() => setAt(k)}
          >
            <span>
              <i />
              <i />
              <i />
            </span>
            <small>{monthShort(x.month)}</small>
          </button>
        ))}
      </div>
      <p className={b.hint}>торкнись вежі</p>
    </div>
  );
}

function TopDay({ f }: SlideProps) {
  const d = f.topDay!;
  const [, m, day] = d.date.split('-');
  return (
    <div className={`${b.page} ${s.alert}`}>
      <p className={s.siren}>⚠ АНОМАЛІЯ В СИСТЕМІ ⚠</p>
      <Cells value={day} className={s.dayCells} />
      <p className={b.kicker}>{dateLabel(d.date)} · сплеск активності</p>
      <strong className={s.sum}>
        <Decrypt text={formatMoneyWhole(d.amount)} delay={500} ms={1500} />
      </strong>
      <Term title={`журнал_${day}.${m}.log`}>
        <ul className={b.list}>
          {d.items.slice(0, 5).map((x, k) => (
            <li key={k} style={vars({ '--i': k })}>
              <span>
                <i>{`${String(9 + k * 2).padStart(2, '0')}:${String(Math.floor(noise(k + 3) * 60)).padStart(2, '0')}`}</i>{' '}
                {x.name}
              </span>
              <span>{formatMoneyWhole(x.amount)}</span>
            </li>
          ))}
        </ul>
      </Term>
    </div>
  );
}

/** Signs packed over what they hide. */
function cipher(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = '#031006';
  ctx.fillRect(0, 0, w, h);
  const size = w / 19;
  ctx.font = `700 ${size}px monospace`;
  ctx.textBaseline = 'top';
  for (let y = 0; y * size * 1.12 < h; y++)
    for (let x = 0; x * size < w; x++) {
      const n = noise(x * 31 + y * 57);
      ctx.fillStyle = n > 0.9 ? '#e9ffe0' : `rgba(98,255,92,${0.25 + n * 0.65})`;
      ctx.fillText(glyph(x * 13 + y * 101), x * size, y * size * 1.12);
    }
}

function Biggest({ f }: SlideProps) {
  const done = useDone();
  const [clear, setClear] = useState(false);
  const x = f.biggest!;
  return (
    <div className={b.page}>
      <Cmd>decrypt найбільша_покупка</Cmd>
      <h2 className={b.title} style={{ fontSize: fit(x.name, 9.5, 120, 2) }}>
        {x.name}
      </h2>
      <p className={b.small}>
        {x.category} · {dateLabel(x.date)}
      </p>
      <div className={s.vault} data-open={clear}>
        <strong>{formatMoneyWhole(x.amount)}</strong>
        <Scratch
          className={s.cipher}
          label="Стерти шифр"
          paint={cipher}
          onClear={() => {
            setClear(true);
            done();
          }}
        />
        {clear && (
          <Burst n={26} reach={95}>
            {(k) => <b className={s.bit}>{glyph(k)}</b>}
          </Burst>
        )}
      </div>
      <p className={b.hint}>{clear ? 'розшифровано' : 'зітри шифр пальцем'}</p>
    </div>
  );
}

function Weekdays({ f }: SlideProps) {
  const max = Math.max(1, ...f.weekdays);
  const top = f.weekdays.indexOf(max);
  const [at, setAt] = useState(top);
  return (
    <div className={b.page}>
      <Cmd>scan --тиждень</Cmd>
      <h2 className={b.title}>{at === top ? `Ціль №1 — ${WEEKDAYS[top]}` : WEEKDAYS[at]}</h2>
      <p className={s.detail} aria-live="polite">
        <b>{formatMoneyWhole(f.weekdays[at])}</b>у середньому за день
      </p>
      <div className={s.radar} data-own>
        <i aria-hidden="true" />
        {f.weekdays.map((v, k) => {
          const a = (k / 7) * Math.PI * 2 - Math.PI / 2;
          const r = 13 + (v / max) * 29;
          return (
            <button
              key={k}
              type="button"
              className={b.tap}
              data-on={k === at}
              aria-label={`${WEEKDAYS[k]}: ${formatMoneyWhole(v)}`}
              style={{
                ...vars({ '--at': `${(k / 7) * 4 - 4}s` }),
                left: `${50 + Math.cos(a) * r}%`,
                top: `${50 + Math.sin(a) * r}%`,
              }}
              onClick={() => setAt(k)}
            >
              <b />
              {['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'нд'][k]}
            </button>
          );
        })}
      </div>
      <p className={b.hint}>торкнись цілі</p>
    </div>
  );
}

function Quiet({ f }: SlideProps) {
  const q = f.quiet!;
  const beat = (x: number) => `L${x},50L${x + 6},50L${x + 9},38L${x + 13},76L${x + 18},10L${x + 23},62L${x + 27},50`;
  return (
    <div className={b.page}>
      <Cmd>ping гаманець</Cmd>
      <svg className={s.ecg} viewBox="0 0 300 90" aria-hidden="true">
        <path pathLength="1" d={`M0,50${beat(12)}${beat(52)}L250,50${beat(254)}L300,50`} />
      </svg>
      <p className={s.siren}>сигнал відсутній</p>
      <Cells value={q.run} className={s.quietCells} />
      <h2 className={b.title}>{plural(q.run, 'день', 'дні', 'днів').replace(/^\d+ /, '')} поспіль без витрат</h2>
      <p className={b.small}>
        {dateLabel(q.from)} — {dateLabel(q.to)}
      </p>
      <div className={s.memory} aria-hidden="true">
        {f.daily.map((v, k) => (
          <i key={k} data-quiet={v === 0} />
        ))}
      </div>
      <p className={b.small}>темні клітинки пам’яті — дні тиші, їх {q.days}</p>
    </div>
  );
}

function Store({ f }: SlideProps) {
  const [x, ...rest] = f.stores;
  const [pings, setPings] = useState(3);
  return (
    <div className={b.page}>
      <Cmd>{`traceroute ${x.name.toLocaleLowerCase('uk')}`}</Cmd>
      <h2 className={`${b.title} ${s.glitch}`} data-text={x.name} style={{ fontSize: fit(x.name, 14, 112) }}>
        {x.name}
      </h2>
      <div className={s.net} aria-hidden="true">
        <span>{say(f, 'ти', 'ти', 'ви')}</span>
        <i />
        <i />
        <i />
        <span>$</span>
      </div>
      <p className={s.detail}>
        <b>{plural(x.visits, 'з’єднання', 'з’єднання', 'з’єднань')}</b>
        передано {formatMoneyWhole(x.amount)}
      </p>
      <Term title="ping">
        <button
          type="button"
          data-own
          data-play
          className={`${b.tap} ${s.pings}`}
          aria-label="Надіслати ще один ping"
          onClick={() => setPings((n) => n + 1)}
        >
          {Array.from({ length: Math.min(6, pings) }, (_, k) => {
            const n = Math.max(0, pings - 6) + k + 1;
            return (
              <span key={n}>
                відповідь від {x.name}: час={Math.round(8 + noise(n) * 40)}мс кошик={n}
              </span>
            );
          })}
        </button>
      </Term>
      {rest.length > 0 && (
        <p className={b.small}>
          запасні вузли:{' '}
          {rest
            .slice(0, 2)
            .map((r) => `${r.name} (${r.visits})`)
            .join(', ')}
        </p>
      )}
    </div>
  );
}

function Product({ f }: SlideProps) {
  const [x, ...rest] = f.products;
  const [scan, setScan] = useState(0);
  const bars = useMemo(() => Array.from({ length: 46 }, (_, k) => 1 + Math.floor(noise(k + x.name.length) * 4)), []);
  return (
    <div className={b.page}>
      <Cmd>scan --штрихкод</Cmd>
      <button
        type="button"
        data-own
        data-play
        className={`${b.tap} ${s.barcode}`}
        aria-label="Сканувати ще раз"
        onClick={() => setScan((n) => n + 1)}
      >
        <span>
          {bars.map((w, k) => (
            <i key={k} style={{ flexGrow: w, opacity: k % 2 ? 0 : 1 }} />
          ))}
        </span>
        <small>
          590 {String(x.spent).padStart(6, '0')} {String(x.times).padStart(3, '0')}
        </small>
        <b key={scan} />
      </button>
      <p className={b.kicker}>об’єкт року ідентифіковано</p>
      <h2 className={b.title} style={{ fontSize: fit(x.name, 12, 120, 2) }}>
        <Decrypt text={x.name} delay={700} />
      </h2>
      <p className={s.detail}>
        <b>×{x.times + scan}</b>
        разом на {formatMoneyWhole(x.spent)}
        {scan > 0 && ` (+${scan} уявних)`}
      </p>
      {rest.length > 0 && (
        <ul className={s.rows}>
          {rest.slice(0, 3).map((r) => (
            <li key={r.name}>
              <span>{r.name}</span>
              <span>×{r.times}</span>
            </li>
          ))}
        </ul>
      )}
      <p className={b.hint}>скануй ще</p>
    </div>
  );
}

function Prices({ f }: SlideProps) {
  return (
    <div className={b.page}>
      <Cmd>git diff ціни.txt</Cmd>
      <h2 className={`${b.title} ${s.glitch}`} data-text="Реальність змінили">
        Реальність змінили
      </h2>
      <Term title="ціни.txt" className={s.diffTerm}>
        <div className={s.diff}>
          {f.dearer.map((p, k) => (
            <div key={p.name} style={vars({ '--i': k })}>
              <b>
                @@ {p.name} @@ <em>+{p.change}%</em>
              </b>
              <del>
                - {formatMoney(p.first)}/{PER[p.unit]}
              </del>
              <ins>
                + {formatMoney(p.last)}/{PER[p.unit]}
              </ins>
            </div>
          ))}
          {f.cheaper && (
            <div data-good style={vars({ '--i': 3 })}>
              <b>
                @@ {f.cheaper.name} @@ <em>−{Math.abs(f.cheaper.change)}%</em>
              </b>
              <ins>+ {formatMoney(f.cheaper.last)}: баг на нашу користь</ins>
            </div>
          )}
        </div>
      </Term>
      <p className={b.small}>Відкотити зміни неможливо: немає прав</p>
    </div>
  );
}

function Recurring({ f }: SlideProps) {
  const list = f.recurring.slice(0, 6);
  return (
    <div className={b.page}>
      <Cmd>crontab -l</Cmd>
      <div className={s.gears} aria-hidden="true">
        <i>✱</i>
        <i>✱</i>
        <i>✱</i>
      </div>
      <Term title="цикли, з яких не вийти">
        <ul className={s.cron}>
          {list.map((r, k) => (
            <li key={r.name} style={vars({ '--i': k })}>
              <i>0 0 1 * *</i>
              <span>{r.name}</span>
              <b>{formatMoneyWhole(r.amount)}</b>
            </li>
          ))}
        </ul>
      </Term>
      <p className={b.small}>while (живу) заплатити(); // разом за рік</p>
      <strong className={s.sum}>
        <Decrypt text={formatMoneyWhole(f.recurring.reduce((a, r) => a + r.total, 0))} delay={800} ms={1500} />
      </strong>
    </div>
  );
}

function Two({ f }: SlideProps) {
  const t = f.two!;
  const her = t.her + t.his ? Math.round((t.her / (t.her + t.his)) * 100) : 50;
  return (
    <div className={b.page}>
      <Cmd>connect ♡ ✧ --назавжди</Cmd>
      <div className={s.link}>
        <span>
          <b>{PERSON_MARK.her}</b>
          {her}%<small>{formatMoneyWhole(t.her)}</small>
        </span>
        <div aria-hidden="true">
          {Array.from({ length: 10 }, (_, k) => (
            <i
              key={k}
              data-back={k % 2 === 1}
              style={{ animationDelay: `${k * -0.33}s`, top: `${10 + noise(k) * 80}%` }}
            >
              {glyph(k + 40)}
            </i>
          ))}
        </div>
        <span>
          <b>{PERSON_MARK.his}</b>
          {100 - her}%<small>{formatMoneyWhole(t.his)}</small>
        </span>
      </div>
      <p className={s.split} aria-hidden="true">
        [{'♡'.repeat(Math.round(her / 5))}
        {'✧'.repeat(20 - Math.round(her / 5))}]
      </p>
      <strong className={s.sum}>
        <Decrypt text={formatMoneyWhole(t.her + t.his)} delay={600} ms={1500} />
      </strong>
      <p className={b.small}>
        {plural(t.count, 'спільний пакет даних', 'спільні пакети даних', 'спільних пакетів даних')}
        {t.repaidCount > 0 && (
          <>
            <br />
            {plural(t.repaidCount, 'Борг закрито', 'Борги закрито', 'Боргів закрито')} на {formatMoneyWhole(t.repaid)}.
            З’єднання стабільне
          </>
        )}
      </p>
    </div>
  );
}

function Finale({ f, onAgain, onClose }: SlideProps) {
  const [pill, setPill] = useState<'red' | 'green' | null>(null);
  const c = characterOf(f);
  return (
    <div className={`${b.page} ${s.finale}`} data-pill={pill ?? 'none'}>
      {pill === null ? (
        <>
          <h2 className={b.title}>Останній вибір</h2>
          <p className={b.small}>Одна покаже, {say(f, 'хто ти', 'хто ти', 'хто ви')}. Друга — теж, але лагідніше</p>
          <div className={s.pills}>
            <button
              type="button"
              data-own
              data-play
              className={b.tap}
              aria-label="Червона пігулка: правда"
              onClick={() => setPill('red')}
            >
              <i />
              правда
            </button>
            <button
              type="button"
              data-own
              className={b.tap}
              aria-label="Зелена пігулка: лагідна правда"
              onClick={() => setPill('green')}
            >
              <i />
              лагідно
            </button>
          </div>
          <p className={b.hint}>обери пігулку</p>
        </>
      ) : (
        <>
          <Burst n={34} reach={120}>
            {(k) => <b className={s.bit}>{glyph(k + 5)}</b>}
          </Burst>
          <p className={b.kicker}>{say(f, 'твій справжній код', 'твій справжній код', 'ваш справжній код')}</p>
          <h2
            className={`${b.title} ${s.glitch}`}
            data-text={c.name}
            style={{ fontSize: fit(longest(c.name), 11.5, 105) }}
          >
            {c.name}
          </h2>
          <Term title="висновок системи">
            <p className={s.why}>{c.why}.</p>
            <p className={s.why}>
              {pill === 'red'
                ? `Правда проста: ${formatMoneyWhole(f.spent)} за ${plural(f.days, 'день', 'дні', 'днів')}, і гроші вже не повернуться.`
                : `${plural(f.count, 'покупка', 'покупки', 'покупок')} — це ${f.count} маленьких рішень жити. Усе було не дарма.`}
            </p>
          </Term>
          <Cmd delay={900}>exit</Cmd>
          <div className={s.actions} data-own>
            <button type="button" onClick={onAgain}>
              [ ще раз ]
            </button>
            <button type="button" onClick={onClose}>
              [ вийти ]
            </button>
          </div>
        </>
      )}
    </div>
  );
}

/** Falling signs behind everything; red on the day of the anomaly. */
function Backdrop({ id }: { id: SlideId }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const red = useRef(false);
  red.current = id === 'topDay';
  useEffect(() => {
    const c = ref.current;
    const ctx = c?.getContext('2d');
    if (!c || !ctx) return;
    const size = 17;
    let drops: number[] = [];
    const fitTo = () => {
      c.width = c.offsetWidth;
      c.height = c.offsetHeight;
      drops = Array.from({ length: Math.ceil(c.width / size) }, () => Math.random() * -60);
      ctx.fillStyle = '#030703';
      ctx.fillRect(0, 0, c.width, c.height);
    };
    fitTo();
    const draw = () => {
      ctx.fillStyle = 'rgba(3,7,3,.13)';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.font = `${size}px monospace`;
      drops.forEach((y, x) => {
        const ch = GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
        ctx.fillStyle = red.current ? '#ff5a5a' : '#d9ffd2';
        ctx.fillText(ch, x * size, y * size);
        ctx.fillStyle = red.current ? 'rgba(200,30,40,.8)' : 'rgba(50,190,60,.8)';
        ctx.fillText(GLYPHS[Math.floor(Math.random() * GLYPHS.length)], x * size, (y - 1) * size);
        drops[x] = y * size > c.height && Math.random() > 0.965 ? 0 : y + 1;
      });
    };
    if (stillness()) {
      for (let k = 0; k < 90; k++) draw();
      return;
    }
    const t = setInterval(draw, 55);
    window.addEventListener('resize', fitTo);
    return () => {
      clearInterval(t);
      window.removeEventListener('resize', fitTo);
    };
  }, []);
  return <canvas ref={ref} className={s.rain} aria-hidden="true" />;
}

const Overlay = () => <div aria-hidden="true" className={s.crt} />;

export const matrixYear: YearSkin = {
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
  seconds: { categories: 12, months: 12, weekdays: 12, store: 12, product: 12 },
  waits: ['cover', 'guess', 'biggest'],
  enter: () => 'glitch',
  enterMs: 700,
  Backdrop,
  Overlay,
};
