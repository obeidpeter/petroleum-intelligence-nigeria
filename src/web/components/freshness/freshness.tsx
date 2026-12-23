import { formatDate } from '../../../shared/format.ts';
import type { Freshness } from '../../../shared/freshness.ts';
import type { MonthStatus } from '../../../shared/measures.ts';
import { formatPeriod } from '../../../shared/periods.ts';
import { StatusWord } from '../status/status.tsx';

export interface FreshnessItem {
  /** The figures of one publication: "Fuel supply". */
  name: string;
  /** The newest month that has a figure: YYYY-MM. */
  period: string;
  status: MonthStatus;
  /** From freshnessOf(). A next month that is due or late is named. */
  freshness?: Freshness;
}

/** The newest month of each publication, in one line above the figures. */
export const FreshnessStrip = ({ items }: { items: readonly FreshnessItem[] }) => (
  <dl class="freshness">
    {items.map(({ name, period, status, freshness }) => (
      <div key={name}>
        <dt>{name}</dt>
        <dd>
          <b>{formatPeriod(period, 'short')}</b> <StatusWord status={status} />
        </dd>
        {freshness && freshness.state !== 'up-to-date' && (
          <dd class="freshness-next">{describeNext(freshness)}</dd>
        )}
      </div>
    ))}
  </dl>
);

/** "December is due any day" or "December is late. It usually appears by 14 January 2027". */
function describeNext({ state, next }: Freshness): string {
  const [month] = formatPeriod(next.period).split(' ');
  return state === 'late'
    ? `${month} is late. It usually appears by ${formatDate(next.on)}`
    : `${month} is due any day`;
}
