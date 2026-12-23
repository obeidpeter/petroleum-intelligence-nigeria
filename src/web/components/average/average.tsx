import type { ComponentChildren } from 'preact';
import { averageWords } from '../../../shared/averages.ts';
import { describeYear, type CoveredMonth } from '../../../shared/coverage.ts';
import { formatQuantity } from '../../../shared/format.ts';
import type { AverageKind } from '../../../shared/shown.ts';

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
      {averageWords(kind)}. {months}
    </small>
  </p>
);

/** The months behind a figure for one year, for a cell of a yearly table. The row names the year. */
export const YearCoverage = ({ months }: { months: readonly CoveredMonth[] }) => (
  <small class="average-months">{describeYear(months)}</small>
);
