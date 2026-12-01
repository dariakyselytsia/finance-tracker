import { useEffect, useState } from 'react';
import { CURRENCIES, nbpRate, type Currency, type NbpRate } from '../data/currency';
import { today } from '../data/dates';
import { useStoredChoice } from './useStoredChoice';

export type DisplayChoice = 'PLN' | Currency;
const CHOICES: readonly DisplayChoice[] = ['PLN', ...CURRENCIES];

export type DisplayRate =
  { status: 'none' } | { status: 'loading' } | { status: 'ready'; rate: NbpRate } | { status: 'failed' };

const rateKey = (c: Currency) => `finance:display-rate:${c}`;

function lastKnown(c: Currency): NbpRate | null {
  try {
    const v = JSON.parse(localStorage.getItem(rateKey(c)) ?? 'null') as NbpRate | null;
    return v && typeof v.rate === 'number' && typeof v.date === 'string' ? v : null;
  } catch {
    return null;
  }
}

/**
 * The Display currency picked on this device (`finance:display`), with
 * today's NBP rate for it. The last rate known is used at once and offline,
 * then replaced by today's.
 */
export function useDisplayCurrency(): [DisplayChoice, DisplayRate, (c: DisplayChoice) => void] {
  const [choice, setChoice] = useStoredChoice<DisplayChoice>('finance:display', CHOICES, 'PLN');
  const [rate, setRate] = useState<DisplayRate>(() => {
    if (choice === 'PLN') return { status: 'none' };
    const known = lastKnown(choice);
    return known ? { status: 'ready', rate: known } : { status: 'loading' };
  });

  useEffect(() => {
    if (choice === 'PLN') {
      setRate({ status: 'none' });
      return;
    }
    let live = true;
    const known = lastKnown(choice);
    setRate(known ? { status: 'ready', rate: known } : { status: 'loading' });
    nbpRate(choice, today(), today()).then(
      (r) => {
        if (!live) return;
        setRate({ status: 'ready', rate: r });
        try {
          localStorage.setItem(rateKey(choice), JSON.stringify(r));
        } catch {
          // Storage blocked: today's rate still works until the page closes.
        }
      },
      () => live && !known && setRate({ status: 'failed' }),
    );
    return () => {
      live = false;
    };
  }, [choice]);

  return [choice, rate, setChoice];
}
