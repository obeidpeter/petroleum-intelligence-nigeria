import type { ComponentChildren } from 'preact';
import { describeYear, type CoveredMonth } from '../../../shared/coverage.ts';
import { formatQuantity } from '../../../shared/format.ts';

/** How an average is worked out. Whoever shows one says which kind it is. */
export type AverageKind =
  /** A daily rate: each month counts by its days. */
  | 'by-days'
  /** A volume: the total divided by the days. */
  | 'volume-by-days'
  /** Each month counts the same, such as for a number of rigs. */
  | 'simple';

const kinds: Record<AverageKind, string> = {
  'by-days': 'Average of the months, each weighted by its days',
  'volume-by-days': 'The volume divided by the days',
  simple: 'Simple average of the monthly figures',
};

/** The words for a kind, for the method in the margin of a table with averages. */
export const averageWords = (kind: AverageKind): string => kinds[kind];

interface Props {
  value: number;
  unit: string;
  digits: number;
  kind: AverageKind;
  /** The months behind it, with their status, in words: "January to November 2026, provisional". */
  months: ComponentChildren;
}

/** One average, with its kind and the months behind it. */
export const Average = ({ value, unit, digits, kind, months }: Props) => (
  <p class="average">
    <b>{formatQuantity(value, unit, digits)}</b>
    <small>
      {kinds[kind]}. {months}
    </small>
  </p>
);

/** The months behind a figure for one year, for a cell of a yearly table. The row names the year. */
export const YearCoverage = ({ months }: { months: readonly CoveredMonth[] }) => (
  <small class="average-months">{describeYear(months)}</small>
);
