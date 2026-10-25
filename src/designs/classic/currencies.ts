import { createContext } from 'react';
import type { Currency } from '../../data/currency';

/** The foreign currencies this person turned on, on this device; none means złoty only. */
export const CurrenciesContext = createContext<readonly Currency[]>([]);
