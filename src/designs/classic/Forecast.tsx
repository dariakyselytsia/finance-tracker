import { monthGenitive, type Month } from '../../data/dates';
import { formatMoneyWhole } from '../../data/money';
import { percentChange } from '../../data/overview';
import type { Forecast } from '../../data/stats';
import ov from './Overview.module.css';

/** "таким темпом до кінця грудня ≈ 6 100 zł · звичайно 5 800 zł". */
export function ForecastLine({ month, f }: { month: Month; f: Forecast }) {
  const change = f.usualEnd ? percentChange(f.usualEnd, f.end) : null;
  return (
    <p className={ov.forecast}>
      таким темпом до кінця {monthGenitive(month)} ≈ <strong>{formatMoneyWhole(f.end)}</strong>
      {f.usualEnd !== null && (
        <>
          {' · '}
          {change !== null && Math.abs(change) < 5 ? 'як звичайно' : `звичайно ${formatMoneyWhole(f.usualEnd)}`}
        </>
      )}
    </p>
  );
}
