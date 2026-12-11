import { rateLabel } from '../../data/currency';
import { dateShort } from '../../data/dates';
import { displayCurrency } from '../../data/money';
import styles from './DisplayRateNote.module.css';

/** Under totals shown in a Display currency: the rate they're at, "1 € = 4,24 zł · курс НБП від 11 гру 2026". */
export function DisplayRateNote() {
  const d = displayCurrency();
  if (!d) return null;
  return (
    <p className={styles.note}>
      {rateLabel(d.currency, d.rate)} · курс НБП від {dateShort(d.date)}
    </p>
  );
}
