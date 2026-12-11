import { useEffect, useState } from 'react';
import { CURRENCIES, CURRENCY_NAME, CURRENCY_SIGN, nbpRate, rateLabel, type Currency } from '../../data/currency';
import { dateShort, today } from '../../data/dates';
import type { DisplayChoice, DisplayRate } from '../../hooks/useDisplayCurrency';
import { useModal } from '../../hooks/useModal';
import app from './App.module.css';
import sheet from './Sheet.module.css';
import own from './CategorySheet.module.css';
import styles from './CurrencySheet.module.css';
import { Backdrop } from './Backdrop';

/**
 * On this device: the Display currency every amount is shown in, and the
 * foreign currencies turned on for entering amounts. Złoty is always on.
 */
export function CurrencySheet({
  enabled,
  onChange,
  shownIn,
  shownRate,
  onShownIn,
  onClose,
}: {
  enabled: readonly Currency[];
  onChange: (list: Currency[]) => void;
  shownIn: DisplayChoice;
  shownRate: DisplayRate;
  onShownIn: (c: DisplayChoice) => void;
  onClose: () => void;
}) {
  useModal(onClose);
  const [rates, setRates] = useState<Partial<Record<Currency, number>>>({});
  useEffect(() => {
    let live = true;
    for (const c of CURRENCIES)
      nbpRate(c, today(), today()).then(
        (r) => live && setRates((all) => ({ ...all, [c]: r.rate })),
        () => {},
      );
    return () => {
      live = false;
    };
  }, []);

  const toggle = (c: Currency) => onChange(enabled.includes(c) ? enabled.filter((x) => x !== c) : [...enabled, c]);

  return (
    <Backdrop onClose={onClose}>
      <div
        className={`${app.card} ${sheet.sheet}`}
        data-ledger="shared"
        role="dialog"
        aria-modal="true"
        aria-label="Валюти"
        onClick={(e) => e.stopPropagation()}
      >
        <div className={sheet.form}>
          <div className={sheet.head}>
            <div>
              <h2 className={own.title}>Валюти</h2>
              <p className={own.subtitle}>лише на цьому пристрої</p>
            </div>
            <button type="button" className={sheet.close} aria-label="Закрити" onClick={onClose}>
              ×
            </button>
          </div>
          <fieldset className={sheet.fieldset}>
            <legend className={sheet.label}>Показувати суми в</legend>
            <div className={sheet.segmented} role="radiogroup" aria-label="Показувати суми в">
              {(['PLN', ...CURRENCIES] as const).map((c) => (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={shownIn === c}
                  className={sheet.segment}
                  onClick={() => onShownIn(c)}
                >
                  {CURRENCY_SIGN[c]}
                </button>
              ))}
            </div>
            <p className={styles.hint}>
              {shownIn === 'PLN'
                ? 'Усе в злотих, як записано.'
                : shownRate.status === 'ready'
                  ? `Усі суми за сьогоднішнім курсом НБП: ${rateLabel(shownIn, shownRate.rate.rate)} від ${dateShort(shownRate.rate.date)}. Записано все так само в злотих.`
                  : shownRate.status === 'loading'
                    ? 'Беру курс НБП…'
                    : 'Немає курсу НБП (немає інтернету?): поки що суми в злотих.'}
            </p>
          </fieldset>
          <p className={styles.hint}>
            Увімкнені валюти можна обрати, коли вносиш витрату чи дохід; біля таких витрат видно і суму у валюті. У
            злотих вона рахується за курсом НБП на день витрати.
          </p>
          <ul className={styles.list}>
            <li>
              <span className={styles.option} aria-disabled="true">
                <span className={styles.sign}>zł</span>
                <span className={styles.name}>злотий</span>
                <span className={styles.state}>завжди</span>
              </span>
            </li>
            {CURRENCIES.map((c) => (
              <li key={c}>
                <button
                  type="button"
                  role="switch"
                  aria-checked={enabled.includes(c) || shownIn === c}
                  aria-disabled={shownIn === c}
                  className={styles.option}
                  onClick={() => shownIn !== c && toggle(c)}
                >
                  <span className={styles.sign}>{CURRENCY_SIGN[c]}</span>
                  <span className={styles.name}>
                    {CURRENCY_NAME[c]} <span className={styles.code}>{c}</span>
                    {rates[c] !== undefined && <span className={styles.rate}>{rateLabel(c, rates[c])}</span>}
                  </span>
                  <span className={styles.state}>
                    {shownIn === c ? 'показ' : enabled.includes(c) ? '✓ увімкнена' : 'вимкнена'}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </Backdrop>
  );
}
