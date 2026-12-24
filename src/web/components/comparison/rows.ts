// The figures of some measures in two months, for the table that compares them.
import { compareMonths, type Comparison } from '../../../shared/change.ts';
import { absencesOf, statusWords, type AbsenceReason } from '../../../shared/coverage.ts';
import { formatQuantity } from '../../../shared/format.ts';
import type { MonthStatus } from '../../../shared/measures.ts';
import type { ShownMeasure } from '../../../shared/shown.ts';

export interface ComparedMonth {
  value: number | null;
  status: MonthStatus;
  /** Why there is no figure, in words. */
  why?: string;
  /** The volume of the month as it is published, when the value is a daily average. */
  volume?: string;
}

export interface ComparedMeasure {
  id: string;
  name: string;
  unit: string;
  digits: number;
  now: ComparedMonth;
  /** Absent when the table shows one month only. */
  before?: ComparedMonth;
  change?: Comparison;
}

const absenceWords: Record<AbsenceReason, string> = {
  'left-out': statusWords.missing,
  'not-yet': statusWords.not_yet_published,
  running: statusWords.not_yet_published,
  'to-come': 'still to come',
  before: 'before the first month on record',
};

/** What a measure has for one month, or why it has nothing. Today is a date (YYYY-MM-DD). */
export function figureOf(
  { months, published }: ShownMeasure,
  period: string,
  today: string,
): ComparedMonth {
  const month = months.find((other) => other.period === period);
  if (!month || month.value === null) {
    const [absence] = absencesOf(months, today, [period]);
    return {
      value: null,
      status: month?.status ?? 'missing',
      why: absenceWords[absence?.reason ?? 'left-out'],
    };
  }
  const { value, status, published: volume } = month;
  return {
    ...{ value, status },
    ...(published && volume !== undefined
      ? { volume: `${formatQuantity(volume, published.unit, published.digits)} in the month` }
      : {}),
  };
}

/** Each measure in one month and in another one. Without the other, only the figures of the month. */
export const compareMeasures = (
  measures: readonly ShownMeasure[],
  { month, against, today }: { month: string; against?: string | undefined; today: string },
): ComparedMeasure[] =>
  measures.map((measure) => ({
    ...{ id: measure.id, name: measure.shortName, unit: measure.unit, digits: measure.digits },
    now: figureOf(measure, month, today),
    ...(against
      ? {
          before: figureOf(measure, against, today),
          change: compareMonths(measure.months, against, month),
        }
      : {}),
  }));
