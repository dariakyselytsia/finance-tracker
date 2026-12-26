import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { dateLabel, monthLabel, monthShort } from '../../../../data/dates';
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
  useMonth,
  useProgress,
  vars,
  WEEKDAYS,
} from '../kit';
import type { SlideProps, YearSkin } from '../YearShow';
import box from './art/box.webp';
import camera from './art/camera.webp';
import cd from './art/cd.webp';
import disc from './art/disc.webp';
import disk from './art/disk.webp';
import folder from './art/folder.webp';
import fries from './art/fries.webp';
import moonpc from './art/moonpc.webp';
import mp3 from './art/mp3.webp';
import pad from './art/pad.webp';
import pc from './art/pc.webp';
import pet from './art/pet.webp';
import phone from './art/phone.webp';
import smile from './art/smile.webp';
import warning from './art/warning.webp';
import s from './retro.module.css';

/** «Рік у грошах» in Retro: a computer of 2006, with its windows, games, screensaver and a flip phone that rings. */

function Win({
  title,
  icon = folder,
  children,
  className = '',
  style,
  onClose,
}: {
  title: string;
  icon?: string;
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
  onClose?: () => void;
}) {
  return (
    <section className={`${s.win} ${className}`} style={style}>
      <header>
        <img src={icon} alt="" />
        <span>{title}</span>
        <i>_</i>
        <i>□</i>
        {onClose ? (
          <button type="button" data-own data-play aria-label={`Закрити вікно: ${title}`} onClick={onClose}>
            ×
          </button>
        ) : (
          <i>×</i>
        )}
      </header>
      <div>{children}</div>
    </section>
  );
}

/** Pixel stars and coins twinkling on the desktop. */
function Pixels({ n = 14, seed = 0 }: { n?: number; seed?: number }) {
  return (
    <div aria-hidden="true" className={s.pixels}>
      {Array.from({ length: n }, (_, k) => (
        <i
          key={k}
          data-kind={k % 3}
          style={{
            left: `${noise(seed + k) * 95}%`,
            top: `${8 + noise(seed + k + 50) * 78}%`,
            animationDelay: `${noise(seed + k + 9) * -3}s`,
          }}
        />
      ))}
    </div>
  );
}

/** A device whose screen is alive: `at` is where the screen is, in % of the picture. */
function Device({
  src,
  at,
  className = '',
  children,
}: {
  src: string;
  at: [x: number, y: number, w: number, h: number];
  className?: string;
  children: ReactNode;
}) {
  const [left, top, width, height] = at.map((v) => `${v}%`);
  return (
    <div className={`${s.device} ${className}`}>
      <img src={src} alt="" />
      <div className={s.lcd} style={{ left, top, width, height }}>
        {children}
      </div>
    </div>
  );
}

function Cover({ f }: SlideProps) {
  const done = useDone();
  const [step, setStep] = useState<'desk' | 'load' | 'open'>('desk');
  const p = useProgress(1700, 0, step === 'load');
  useEffect(() => {
    if (step !== 'load') return;
    const t = setTimeout(() => {
      setStep('open');
      done();
    }, 1800);
    return () => clearTimeout(t);
  }, [step]);
  return (
    <div className={b.page}>
      <Pixels />
      {step === 'desk' && (
        <>
          <img src={smile} alt="" className={s.smile} />
          <button type="button" data-own data-play className={`${b.tap} ${s.icon}`} onClick={() => setStep('load')}>
            <img src={cd} alt="" />
            <span>рік_{f.year}.exe</span>
          </button>
          <p className={b.hint}>запусти програму</p>
        </>
      )}
      {step === 'load' && (
        <Win title="Завантаження" icon={disk} className={s.pop}>
          <p>Розпаковую {f.year} рік…</p>
          <div className={s.loading}>
            {Array.from({ length: 16 }, (_, k) => (
              <i key={k} data-on={p > k / 16} />
            ))}
          </div>
          <small>{['збираю чеки', 'рахую каву', 'протираю диск', 'майже все'][Math.min(3, Math.floor(p * 4))]}</small>
        </Win>
      )}
      {step === 'open' && (
        <>
          <Burst n={22} reach={95}>
            {(k) => <img src={[cd, disk, folder, pad][k % 4]} alt="" style={{ width: `${7 + noise(k) * 5}cqw` }} />}
          </Burst>
          <Win title={say(f, 'її комп’ютер', 'його комп’ютер', 'наш комп’ютер')} icon={moonpc} className={s.pop}>
            <strong className={s.wordart}>{f.year}</strong>
            <h2 className={b.title}>Рік у грошах</h2>
            <p className={b.small}>
              {dateLabel(f.from)} — {dateLabel(f.to)}
            </p>
          </Win>
        </>
      )}
    </div>
  );
}

function Numbers({ f }: SlideProps) {
  const p = useProgress(1800, 500);
  const used = f.income ? Math.min(1, f.spent / f.income) : 1;
  return (
    <div className={b.page}>
      <Pixels seed={12} n={9} />
      <Win title="Властивості: Гаманець (C:)" icon={disk} className={s.pop}>
        <div className={s.pie} style={vars({ '--used': used * p })}>
          <i />
          <i />
        </div>
        <ul className={s.disk}>
          <li>
            <i data-kind="used" /> витрачено
            <b>
              <Money value={f.spent} delay={500} />
            </b>
          </li>
          {f.income ? (
            <>
              <li>
                <i data-kind="free" /> вільно <b>{formatMoneyWhole(Math.max(0, f.income - f.spent))}</b>
              </li>
              <li>
                <i /> місткість <b>{formatMoneyWhole(f.income)}</b>
              </li>
            </>
          ) : null}
        </ul>
        <div className={s.stats}>
          <span>
            файлів <b>{f.count}</b>
          </span>
          <span>
            щодня <b>{formatMoneyWhole(f.perDay)}</b>
          </span>
        </div>
      </Win>
      <p className={b.small}>Очищення диска не рекомендується</p>
    </div>
  );
}

function Guess({ f }: SlideProps) {
  const { cards, top, picked, right, pick } = useGuess(f);
  const [blink, setBlink] = useState(false);
  useEffect(() => {
    const t = setInterval(() => setBlink((v) => !v), 700);
    return () => clearInterval(t);
  }, []);
  const face =
    picked === null
      ? blink
        ? '(•‿•)'
        : '(-‿-)'
      : right
        ? blink
          ? '\\(^o^)/'
          : '/(^o^)\\'
        : blink
          ? '(T_T)'
          : '(;_;)';
  return (
    <div className={b.page}>
      <Device src={pet} at={[14, 23, 56, 56]} className={s.pet}>
        <pre>{face}</pre>
        {picked !== null && <small>{right ? '+100 досвіду' : '-1 життя'}</small>}
      </Device>
      <Win title="Вікторина.exe" icon={pad} className={s.pop}>
        <p>Куди пішло найбільше?</p>
        <div className={s.radios}>
          {cards.map((c, k) => (
            <button
              key={c.name}
              type="button"
              data-own={picked === null || undefined}
              data-play
              data-on={picked === k}
              data-top={picked !== null && c === top}
              disabled={picked !== null}
              onClick={() => pick(k)}
            >
              <i />
              <span>{c.name}</span>
              {picked !== null && <b>{c.share}%</b>}
              {picked !== null && <em style={{ width: `${c.share}%` }} />}
            </button>
          ))}
        </div>
      </Win>
      <p className={b.hint}>{picked === null ? 'обери відповідь' : `${top.name}: ${formatMoneyWhole(top.amount)}`}</p>
    </div>
  );
}

function Categories({ f }: SlideProps) {
  const top = f.categories.slice(0, 6);
  const [at, setAt] = useState(0);
  const c = top[at];
  return (
    <div className={b.page}>
      <p className={b.kicker}>хіт-парад року</p>
      <button
        type="button"
        data-own
        data-play
        className={b.tap}
        aria-label="Наступний трек"
        onClick={() => setAt((at + 1) % top.length)}
      >
        <Device src={mp3} at={[5, 11, 47.5, 78]} className={s.mp3}>
          <small>
            ♫ грає {at + 1}/{top.length}
          </small>
          <b style={{ fontSize: fit(longest(c.name), 5.4, 40, 1, 2.6) }}>{c.name}</b>
          <span className={s.eq} key={at}>
            {Array.from({ length: 12 }, (_, k) => (
              <i
                key={k}
                style={{ animationDelay: `${noise(k + at) * -1.2}s`, height: `${30 + noise(k * 3 + at) * 70}%` }}
              />
            ))}
          </span>
        </Device>
      </button>
      <Win title="Плейлист: мої витрати" icon={cd} className={s.playlist}>
        <ol>
          {top.map((x, k) => (
            <li key={x.name} data-on={k === at}>
              <span>
                {k + 1}. {x.name}
              </span>
              <b>{x.share}%</b>
              <small>{formatMoneyWhole(x.amount)}</small>
              <i style={{ width: `${(x.amount / top[0].amount) * 100}%`, animationDelay: `${0.5 + k * 0.12}s` }} />
            </li>
          ))}
        </ol>
      </Win>
      <p className={b.hint}>перемкни трек</p>
    </div>
  );
}

function Months({ f }: SlideProps) {
  const { max, at, setAt, m, mark } = useMonth(f);
  const blocks = (v: number | null) => Math.max(1, Math.round(((v ?? 0) / max) * 11));
  return (
    <div className={`${b.page} ${s.game}`}>
      <div className={s.hud} aria-live="polite">
        <span>
          РІВЕНЬ <b>{at + 1}</b>
        </span>
        <span>
          {monthLabel(m.month).replace(/ \d+$/, '')} <b>{mark}</b>
        </span>
        <span>
          ОЧКИ <b>{formatMoneyWhole(m.spent ?? 0)}</b>
        </span>
      </div>
      <div className={s.clouds} aria-hidden="true">
        <i />
        <i />
        <i />
      </div>
      <div className={s.level} data-own>
        <img
          key={at}
          src={smile}
          alt=""
          className={s.hero}
          style={vars({ '--x': (at + 0.5) / 12, '--y': blocks(m.spent) })}
        />
        {f.months.map((x, k) => (
          <button
            key={x.month}
            type="button"
            className={b.tap}
            data-on={k === at}
            disabled={x.spent === null}
            aria-label={`${monthLabel(x.month)}: ${formatMoneyWhole(x.spent ?? 0)}`}
            onClick={() => setAt(k)}
          >
            {k !== at && x.spent !== null && <em style={{ animationDelay: `${k * -0.2}s` }} />}
            {Array.from({ length: blocks(x.spent) }, (_, n) => (
              <i key={n} style={{ animationDelay: `${0.2 + k * 0.05 + n * 0.05}s` }} />
            ))}
            <small>{monthShort(x.month)}</small>
          </button>
        ))}
      </div>
      <p className={b.hint}>стрибай на місяць</p>
    </div>
  );
}

function TopDay({ f }: SlideProps) {
  const d = f.topDay!;
  const [flash, setFlash] = useState(0);
  const [y, m, day] = d.date.split('-');
  return (
    <div className={b.page}>
      <p className={b.kicker}>найдорожчий кадр</p>
      <button
        type="button"
        data-own
        data-play
        className={b.tap}
        aria-label="Зробити фото"
        onClick={() => setFlash((n) => n + 1)}
      >
        <Device src={camera} at={[9, 20, 55, 72]} className={s.camera}>
          <div className={s.photo}>
            <b>{formatMoneyWhole(d.amount)}</b>
            <small>
              &apos;{y.slice(2)} {Number(m)} {Number(day)}
            </small>
            <i>● REC</i>
          </div>
        </Device>
      </button>
      <Win title={`${day}.${m}.txt`} className={s.notes}>
        <ul className={b.list}>
          {d.items.slice(0, 4).map((x, k) => (
            <li key={k} style={vars({ '--i': k })}>
              <span>{x.name}</span>
              <span>{formatMoneyWhole(x.amount)}</span>
            </li>
          ))}
        </ul>
      </Win>
      <p className={b.hint}>клац!</p>
      {flash > 0 && <i key={flash} className={s.flash} aria-hidden="true" />}
    </div>
  );
}

const ADS: [title: string, text: string][] = [
  ['Вітаємо!!!', 'Ви мільйонний відвідувач! Закрийте вікно, щоб нічого не отримати'],
  ['УВАГА', 'Ваш гаманець схуд на 40%. Лікарі в шоці'],
  ['Антивірус', 'Знайдено 1 велику покупку. Приховати?'],
  ['Реклама', 'Дізнайся ціну! Один простий трюк ×'],
];

function Biggest({ f }: SlideProps) {
  const done = useDone();
  const [left, setLeft] = useState(ADS.length);
  const x = f.biggest!;
  return (
    <div className={b.page}>
      <Pixels seed={44} n={8} />
      <Win title="секретний_файл.txt" icon={disk} className={s.secret}>
        <p className={b.kicker}>найбільша покупка року</p>
        <h2 className={b.title} style={{ fontSize: fit(x.name, 9, 115, 2) }}>
          {x.name}
        </h2>
        <strong data-on={left === 0}>{formatMoneyWhole(x.amount)}</strong>
        <small>
          {x.category} · {dateLabel(x.date)}
        </small>
      </Win>
      {ADS.slice(0, left).map(([title, text], k) => (
        <Win
          key={title}
          title={title}
          icon={warning}
          className={s.ad}
          style={vars({ '--x': `${[-5, 6, -3, 5][k]}cqw`, '--y': `${[-13, 12, 3, -4][k]}cqh`, '--i': k })}
          onClose={() => {
            setLeft((n) => n - 1);
            if (left === 1) done();
          }}
        >
          <p>{text}</p>
        </Win>
      ))}
      {left === 0 && (
        <Burst n={16} reach={85}>
          {() => <i className={s.coin} />}
        </Burst>
      )}
      <p className={b.hint}>{left ? `закрий рекламу: ${left}` : 'файл відкрито'}</p>
    </div>
  );
}

function Weekdays({ f }: SlideProps) {
  const max = Math.max(1, ...f.weekdays);
  const top = f.weekdays.indexOf(max);
  return (
    <div className={`${b.page} ${s.arcade}`}>
      <p className={b.kicker}>обери бійця</p>
      <h2 className={b.title}>Бос тижня — {WEEKDAYS[top]}</h2>
      <ul className={s.hp}>
        {f.weekdays.map((v, k) => {
          const hearts = Math.max(1, Math.round((v / max) * 10));
          return (
            <li key={k} data-top={k === top} style={vars({ '--i': k })}>
              <b>{WEEKDAYS[k]}</b>
              <span aria-hidden="true">
                {Array.from({ length: 10 }, (_, n) => (
                  <i key={n} data-on={n < hearts} style={{ animationDelay: `${0.5 + k * 0.1 + n * 0.05}s` }}>
                    ♥
                  </i>
                ))}
              </span>
              <small>{formatMoneyWhole(v)}</small>
            </li>
          );
        })}
      </ul>
      <p className={b.small}>витрати в середньому за день</p>
    </div>
  );
}

function Quiet({ f }: SlideProps) {
  const q = f.quiet!;
  const [hue, setHue] = useState(0);
  return (
    <div className={`${b.page} ${s.saver}`}>
      <div className={s.bounceX}>
        <button
          type="button"
          data-own
          data-play
          className={`${b.tap} ${s.bounceY}`}
          style={{ filter: `hue-rotate(${hue * 67}deg)` }}
          aria-label="Штовхнути заставку"
          onClick={() => setHue(hue + 1)}
        >
          <img src={moonpc} alt="" />
          <strong>{q.run}</strong>
        </button>
      </div>
      <div className={s.asleep}>
        <h2 className={b.title}>{plural(q.run, 'день', 'дні', 'днів')} гаманець був у режимі сну</h2>
        <p className={b.small}>
          {dateLabel(q.from)} — {dateLabel(q.to)}
          <br />
          усього днів без витрат: {q.days}
        </p>
      </div>
    </div>
  );
}

function Store({ f }: SlideProps) {
  const [x, ...rest] = f.stores;
  const [talk, setTalk] = useState(false);
  return (
    <div className={b.page}>
      <Pixels seed={60} n={8} />
      <h2 className={b.title}>{talk ? 'Алло, це ви?' : 'Вам дзвонять!'}</h2>
      <div className={s.phone} data-ring={!talk}>
        <img src={phone} alt="" />
        <div className={s.phoneLcd}>
          <small>{talk ? 'розмова' : 'вхідний ♥'}</small>
          <b style={{ fontSize: fit(x.name, 4.4, 24, 1, 1.9) }}>{x.name}</b>
          <span>{talk ? `${x.visits} хв` : '♪ ♫ ♪'}</span>
        </div>
      </div>
      {talk ? (
        <div className={s.chat}>
          <p>Ти приходиш так часто… Вже {plural(x.visits, 'раз', 'рази', 'разів')} за рік!</p>
          <p>
            І {say(f, 'лишила', 'лишив', 'лишили')} мені {formatMoneyWhole(x.amount)} ♥
          </p>
          {rest[0] && (
            <p>
              Тільки не кажи{' '}
              {rest
                .slice(0, 2)
                .map((r) => `${r.name} (${r.visits})`)
                .join(' і ')}
              …
            </p>
          )}
        </div>
      ) : (
        <button type="button" data-own data-play className={s.answer} onClick={() => setTalk(true)}>
          Відповісти
        </button>
      )}
    </div>
  );
}

function Product({ f }: SlideProps) {
  const [x, ...rest] = f.products;
  const [hits, setHits] = useState(0);
  const p = useProgress(1800, 400);
  return (
    <div className={`${b.page} ${s.arcade}`}>
      <p className={b.kicker}>досягнення розблоковано</p>
      <button
        type="button"
        data-own
        data-play
        className={`${b.tap} ${s.prize}`}
        aria-label="Бити комбо"
        onClick={() => setHits((n) => n + 1)}
      >
        <i />
        <img key={hits} src={fries} alt="" />
        {hits > 0 && (
          <b key={`h${hits}`} style={{ left: `${20 + noise(hits) * 50}%` }}>
            +1
          </b>
        )}
      </button>
      <strong className={s.combo}>КОМБО ×{Math.round(x.times * p)}</strong>
      <h2 className={b.title} style={{ fontSize: fit(x.name, 11, 120, 2) }}>
        {x.name}
      </h2>
      <p className={b.small}>продукт року · разом {formatMoneyWhole(x.spent)}</p>
      {rest.length > 0 && (
        <ol className={s.scores}>
          {rest.slice(0, 3).map((r, k) => (
            <li key={r.name}>
              <span>
                {k + 2}. {r.name}
              </span>
              <b>×{r.times}</b>
            </li>
          ))}
        </ol>
      )}
      <p className={b.hint}>бий комбо</p>
    </div>
  );
}

function Prices({ f }: SlideProps) {
  const [copies, setCopies] = useState(0);
  return (
    <div className={b.page}>
      <h2 className={b.title}>Збій у цінах</h2>
      <div className={s.errors}>
        {f.dearer.map((p, k) => (
          <Win
            key={p.name}
            title={`Помилка 0x${p.change}`}
            icon={warning}
            className={s.error}
            style={vars({ '--i': k })}
          >
            <img src={warning} alt="" />
            <p>
              <b>{p.name}</b> не відповідає старій ціні
              <small>
                {formatMoney(p.first)} → {formatMoney(p.last)}/{PER[p.unit]}
              </small>
            </p>
            <strong>+{p.change}%</strong>
          </Win>
        ))}
        {/* A window that has stopped answering leaves its trail. */}
        {Array.from({ length: copies }, (_, k) => (
          <Win key={k} title="Ціни.exe" icon={warning} className={s.trail} style={vars({ '--k': k })}>
            <p>Не відповідає</p>
          </Win>
        ))}
      </div>
      <button
        type="button"
        data-own
        data-play
        className={s.answer}
        onClick={() => setCopies((n) => (n >= 14 ? 0 : n + 7))}
      >
        Повернути старі ціни
      </button>
      {f.cheaper && (
        <p className={b.small}>
          Оновлення: {f.cheaper.name.toLocaleLowerCase('uk')} −{Math.abs(f.cheaper.change)}%
        </p>
      )}
    </div>
  );
}

function Recurring({ f }: SlideProps) {
  const list = f.recurring.slice(0, 6);
  const total = f.recurring.reduce((a, r) => a + r.total, 0);
  return (
    <div className={b.page}>
      <img src={pc} alt="" className={s.pc} />
      <Win title="Диспетчер завдань" icon={moonpc} className={s.tasks}>
        <p>Працюють у фоні щомісяця:</p>
        <ul>
          {list.map((r, k) => (
            <li key={r.name}>
              <span>{r.name.toLocaleLowerCase('uk')}.exe</span>
              <i>
                <b style={vars({ '--w': `${Math.max(6, (r.total / list[0].total) * 100)}%`, '--i': k })} />
              </i>
              <small>
                {formatMoneyWhole(r.amount)}×{r.months}
              </small>
            </li>
          ))}
        </ul>
      </Win>
      <p className={b.small}>за рік з’їли пам’яті на</p>
      <strong className={b.big}>
        <Money value={total} delay={600} />
      </strong>
    </div>
  );
}

function Two({ f }: SlideProps) {
  const t = f.two!;
  const her = t.her + t.his ? Math.round((t.her / (t.her + t.his)) * 100) : 50;
  return (
    <div className={`${b.page} ${s.arcade}`}>
      <div className={s.fight}>
        <span>
          <b>ГРАВЕЦЬ 1</b>
          <i style={vars({ '--w': `${her}%` })} />
        </span>
        <em>VS</em>
        <span>
          <b>ГРАВЕЦЬ 2</b>
          <i style={vars({ '--w': `${100 - her}%` })} />
        </span>
      </div>
      <div className={s.ring}>
        <span>
          <b>{PERSON_MARK.her}</b>
          {her}%<small>{formatMoneyWhole(t.her)}</small>
        </span>
        <i aria-hidden="true">♥</i>
        <span>
          <b>{PERSON_MARK.his}</b>
          {100 - her}%<small>{formatMoneyWhole(t.his)}</small>
        </span>
      </div>
      <h2 className={s.combo}>Перемогла любов!</h2>
      <strong className={b.big}>
        <Money value={t.her + t.his} delay={800} />
      </strong>
      <p className={b.small}>
        {plural(t.count, 'спільний раунд', 'спільні раунди', 'спільних раундів')}
        {t.repaidCount > 0 &&
          ` · ${plural(t.repaidCount, 'Борг повернено', 'Борги повернено', 'Боргів повернено')}: ${formatMoneyWhole(t.repaid)}`}
      </p>
    </div>
  );
}

function Finale({ f, onAgain, onClose }: SlideProps) {
  const [step, setStep] = useState<'disc' | 'in' | 'card'>('disc');
  useEffect(() => {
    if (step !== 'in') return;
    const t = setTimeout(() => setStep('card'), 1700);
    return () => clearTimeout(t);
  }, [step]);
  const c = characterOf(f);
  const stat = (v: number) => Math.min(10, Math.max(1, Math.round(v * 10)));
  const stats: [string, number][] = [
    ['Сила волі', stat(((f.quiet?.days ?? 0) / f.days) * 1.8)],
    ['Вірність', stat(((f.stores[0]?.amount ?? 0) / f.spent) * 3)],
    ['Ощадність', stat(f.income ? ((f.income - f.spent) / f.income) * 1.4 : 0.5)],
    ['Азарт', stat(f.count / f.days / 2)],
  ];
  return (
    <div className={b.page}>
      <Pixels seed={90} />
      {step !== 'card' ? (
        <>
          <h2 className={b.title}>{step === 'disc' ? 'Останній диск' : 'Читаю диск…'}</h2>
          <button
            type="button"
            data-own
            data-play
            className={`${b.tap} ${s.disc}`}
            data-in={step === 'in'}
            aria-label="Вставити диск"
            onClick={() => setStep('in')}
          >
            <img src={disc} alt="" />
          </button>
          <div className={s.drive} data-busy={step === 'in'}>
            <img src={box} alt="" />
            <i />
          </div>
          <p className={b.hint}>{step === 'disc' ? 'встав диск у дисковод' : 'бззз… клац… бззз'}</p>
        </>
      ) : (
        <>
          <Burst n={24} reach={105}>
            {(k) => <img src={[cd, pad, disk, fries][k % 4]} alt="" style={{ width: `${7 + noise(k) * 5}cqw` }} />}
          </Burst>
          <Win
            title={say(f, 'твій персонаж', 'твій персонаж', 'ваші персонажі')}
            icon={pad}
            className={`${s.pop} ${s.hero2}`}
          >
            <img src={smile} alt="" />
            <h2 style={{ fontSize: fit(longest(c.name), 10, 95) }}>{c.name}</h2>
            <p>{c.why}</p>
            <ul>
              {stats.map(([k, v]) => (
                <li key={k}>
                  {k}
                  <span aria-label={`${v} з 10`}>
                    {Array.from({ length: 10 }, (_, n) => (
                      <i key={n} data-on={n < v} style={{ animationDelay: `${0.6 + n * 0.06}s` }} />
                    ))}
                  </span>
                </li>
              ))}
            </ul>
          </Win>
          <div className={s.actions} data-own>
            <button type="button" className={s.answer} onClick={onAgain}>
              Ще раз
            </button>
            <button type="button" className={s.answer} onClick={onClose}>
              Вийти
            </button>
          </div>
        </>
      )}
    </div>
  );
}

const Backdrop = () => <div aria-hidden="true" className={s.wallpaper} />;

/** The taskbar, whose clock runs from morning to midnight as the year goes by, and the screen's own lines. */
function Overlay({ at }: { at: number }) {
  const minutes = Math.round(8 * 60 + at * (15 * 60 + 59));
  return (
    <>
      <div aria-hidden="true" className={s.crt} />
      <div aria-hidden="true" className={s.taskbar}>
        <b>❀ Пуск</b>
        <span>Рік у грошах</span>
        <i>
          {String(Math.floor(minutes / 60)).padStart(2, '0')}:{String(minutes % 60).padStart(2, '0')}
        </i>
      </div>
    </>
  );
}

export const retroYear: YearSkin = {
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
  seconds: { categories: 12, months: 12, product: 12, store: 13, prices: 12 },
  waits: ['cover', 'guess', 'biggest'],
  enter: () => 'pixel',
  enterMs: 600,
  Backdrop,
  Overlay,
};
