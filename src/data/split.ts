import type { IsoDate } from './dates';
import type { Grosze } from './money';
import type { LedgerId } from './types';

/** How a Shared expense is divided; only Shared expenses are split. */
export type Split = 'none' | 'half' | 'all';
export const SPLITS: readonly Split[] = ['none', 'half', 'all'];

/** The one "Whose expense" choice: personal, shared, 50/50, or all on the other person. */
export type Whose = 'mine' | 'shared' | 'half' | 'all';
export const WHOSE: readonly Whose[] = ['mine', 'shared', 'half', 'all'];

export function whoseOf(shared: boolean, split: Split): Whose {
  if (!shared) return 'mine';
  return split === 'none' ? 'shared' : split;
}

export function fromWhose(w: Whose): { shared: boolean; split: Split } {
  if (w === 'mine') return { shared: false, split: 'none' };
  return { shared: true, split: w === 'shared' ? 'none' : w };
}

/** What the other person owes the Payer for one split amount. */
export function owedFor(amount: Grosze, split: Split): Grosze {
  return split === 'all' ? amount : split === 'half' ? Math.round(amount / 2) : 0;
}

/** What the other person owes for a Receipt: every shared, split line together. */
export function receiptOwed(
  lines: readonly { ledger: LedgerId; split: Split; total: Grosze; deposit?: boolean }[],
): Grosze {
  let owed = 0;
  for (const l of lines) {
    if (l.ledger !== 'shared' || l.deposit) continue;
    owed += l.split === 'all' ? l.total : l.split === 'half' ? l.total / 2 : 0;
  }
  return Math.round(owed);
}

/** Fixed ids, so a linked Debt is found without a query. */
export const linkedDebtId = {
  transaction: (id: string) => `tx_${id}`,
  receipt: (id: string) => `receipt_${id}`,
};

export interface LinkedDebtState {
  status: 'open' | 'repaid' | 'written-off';
  amount: Grosze;
  /** Part written off against the other person's Debts. */
  writtenOff: Grosze;
  note: string;
  date: IsoDate;
}

export type DebtSync = 'none' | 'create' | 'update' | 'delete';

/**
 * Whether a linked Debt still follows its Expense or Receipt: only while open
 * and nothing of it is written off. Repaid or (even partly) written off, it is final.
 */
export function followsSource(d: Pick<LinkedDebtState, 'status' | 'writtenOff'>): boolean {
  return d.status === 'open' && d.writtenOff === 0;
}

/**
 * What to do with a linked Debt when its Expense or Receipt is saved. A final
 * Debt stays as it is; one that follows its source takes the amount, note and
 * date, and goes when nothing is owed any more.
 */
export function planDebtSync(
  existing: LinkedDebtState | null,
  want: { amount: Grosze; note: string; date: IsoDate },
): DebtSync {
  if (existing && !followsSource(existing)) return 'none';
  if (want.amount <= 0) return existing ? 'delete' : 'none';
  if (!existing) return 'create';
  const same = existing.amount === want.amount && existing.note === want.note && existing.date === want.date;
  return same ? 'none' : 'update';
}
