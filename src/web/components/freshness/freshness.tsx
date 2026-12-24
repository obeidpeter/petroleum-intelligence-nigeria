import { describeAbsence } from '../../../shared/coverage.ts';
import { describeNext, type Freshness } from '../../../shared/freshness.ts';
import type { MonthStatus } from '../../../shared/measures.ts';
import { formatPeriod } from '../../../shared/periods.ts';
import { StatusWord } from '../status/status.tsx';

export interface FreshnessItem {
  /** The figures of one publication: "Fuel supply". */
  name: string;
  /** The newest month that has a figure: YYYY-MM. */
  period: string;
  status: MonthStatus;
  /** Later months that came out without a figure that can be used, in order. */
  leftOut?: readonly string[];
  /** From freshnessOf(). A next month that could be out by now is named. */
  freshness?: Freshness;
  /** The day on which the source was last opened: YYYY-MM-DD. */
  readOn: string;
}

/** The newest month of each publication, in one line above the figures. */
export const FreshnessStrip = ({ items }: { items: readonly FreshnessItem[] }) => (
  <dl class="freshness">
    {items.map(({ name, period, status, leftOut = [], freshness, readOn }) => (
      <div key={name}>
        <dt>{name}</dt>
        <dd>
          <b>{formatPeriod(period, 'short')}</b> <StatusWord status={status} />
        </dd>
        {leftOut.length > 0 && (
          <dd class="freshness-next">
            {describeAbsence({ reason: 'left-out', periods: [...leftOut] })}
          </dd>
        )}
        {freshness && freshness.state !== 'up-to-date' && (
          <dd class="freshness-next">{describeNext(freshness, readOn)}</dd>
        )}
      </div>
    ))}
  </dl>
);
