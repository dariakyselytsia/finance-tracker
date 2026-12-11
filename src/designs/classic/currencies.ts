import { createContext } from 'react';
import type { Currency } from '../../data/currency';
import type { DisplayChoice } from '../../hooks/useDisplayCurrency';

/** The foreign currencies this person turned on, on this device; none means złoty only. */
export const CurrenciesContext = createContext<readonly Currency[]>([]);

/** The Display currency picked on this device; a new Transaction starts in it. */
export const DisplayContext = createContext<DisplayChoice>('PLN');
