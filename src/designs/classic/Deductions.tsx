import { Fragment, type CSSProperties } from 'react';
import { formatMoney, type Grosze } from '../../data/money';
import type { DeductionPart } from '../../data/transactions';
import styles from './Deductions.module.css';

const COLOURS = 6;

/**
 * The same Tag always gets the same colour from the theme's palette: by its
 * place among the Category's Tags, so the first six differ, else by its letters.
 */
function colourOf(tag: string, known: readonly string[]): string {
  const key = tag.toLocaleLowerCase('uk');
  let i = known.findIndex((t) => t.toLocaleLowerCase('uk') === key);
  if (i < 0) {
    let h = 0;
    for (const ch of key) h = (h * 31 + ch.codePointAt(0)!) >>> 0;
    i = h;
  }
  return `var(--cat-${(i % COLOURS) + 1})`;
}

/** A Deduction's Tag (ZUS, PIT…) as a pill, in its own colour. */
export function TagPill({ tag, known = [] }: { tag: string; known?: readonly string[] }) {
  return (
    <span className={styles.pill} style={{ '--tag': colourOf(tag, known) } as CSSProperties}>
      {tag}
    </span>
  );
}

/**
 * Under net income, one per line: what it was before Deductions, then each
 * one taken from it ("брудними 10 000 zł", "− ЄП 500 zł").
 */
export function IncomeBreakdown({
  gross,
  deductions,
  nameOf,
  money = formatMoney,
}: {
  gross: Grosze;
  deductions: readonly DeductionPart[];
  /** The Category's name, for an untagged Deduction. */
  nameOf: (categoryId: string) => string;
  money?: (g: Grosze) => string;
}) {
  if (deductions.length === 0) return null;
  return (
    <div className={styles.breakdown}>
      <span>брудними</span>
      <span className={styles.amount}>{money(gross)}</span>
      {deductions.map((d) => (
        <Fragment key={`${d.categoryId}|${d.tag}`}>
          <span>− {d.tag || nameOf(d.categoryId).toLocaleLowerCase('uk')}</span>
          <span className={styles.amount}>{money(d.amount)}</span>
        </Fragment>
      ))}
    </div>
  );
}
