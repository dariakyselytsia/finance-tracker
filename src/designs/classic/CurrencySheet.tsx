import { useEffect, useState } from 'react';
import { CURRENCIES, CURRENCY_NAME, CURRENCY_SIGN, formatRate, nbpRate, type Currency } from '../../data/currency';
import { today } from '../../data/dates';
import { useModal } from '../../hooks/useModal';
import app from './App.module.css';
import sheet from './Sheet.module.css';
import own from './CategorySheet.module.css';
import styles from './CurrencySheet.module.css';
import { Backdrop } from './Backdrop';

/**
 * Turns foreign currencies on or off for entering amounts, on this device.
 * Złoty is always on; totals are always in złoty.
 */
export function CurrencySheet({
  enabled,
  onChange,
  onClose,
}: {
  enabled: readonly Currency[];
  onChange: (list: Currency[]) => void;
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
          <p className={styles.hint}>
            Увімкнені валюти можна обрати, коли вносиш витрату чи дохід; біля таких витрат видно і суму у валюті.
            Підсумки й графіки завжди в злотих, за курсом НБП на день витрати.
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
                  aria-checked={enabled.includes(c)}
                  className={styles.option}
                  onClick={() => toggle(c)}
                >
                  <span className={styles.sign}>{CURRENCY_SIGN[c]}</span>
                  <span className={styles.name}>
                    {CURRENCY_NAME[c]} <span className={styles.code}>{c}</span>
                    {rates[c] !== undefined && (
                      <span className={styles.rate}>
                        1 {CURRENCY_SIGN[c]} = {formatRate(rates[c])} zł
                      </span>
                    )}
                  </span>
                  <span className={styles.state}>{enabled.includes(c) ? '✓ увімкнена' : 'вимкнена'}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </Backdrop>
  );
}
