import { useContext } from 'react';
import { formatCurrency, isCurrency, type Original } from '../../data/currency';
import { CurrenciesContext } from './currencies';

/**
 * The amount as entered, under its złoty value: "10 €". Shown for currencies
 * the person turned on, and always for others (from the bank), which can't be.
 */
export function OriginalAmount({ original, className }: { original: Original | null; className?: string }) {
  const enabled = useContext(CurrenciesContext);
  if (!original) return null;
  if (isCurrency(original.currency) && !enabled.includes(original.currency)) return null;
  return <span className={className}>{formatCurrency(original.amount, original.currency)}</span>;
}
