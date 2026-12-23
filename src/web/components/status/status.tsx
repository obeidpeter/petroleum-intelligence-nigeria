import type { ComponentChildren } from 'preact';
import { groupByStatus, statusWords, type CoveredMonth } from '../../../shared/coverage.ts';
import type { MonthStatus } from '../../../shared/measures.ts';
import { formatPeriods } from '../../../shared/periods.ts';

/** The mark of a status. A word stands beside it everywhere, except in the strip of months. */
export function StatusMark({ status }: { status: MonthStatus }) {
  return (
    <svg class="status-mark" viewBox="0 0 10 10" aria-hidden="true">
      {drawings[status]}
    </svg>
  );
}

const ring = <circle cx="5" cy="5" r="4" />;
const drawings: Record<MonthStatus, ComponentChildren> = {
  reported: <circle cx="5" cy="5" r="5" class="status-full" />,
  provisional: ring,
  revised: (
    <>
      {ring}
      <path d="M5 0a5 5 0 0 1 0 10Z" class="status-full" />
    </>
  ),
  missing: <path d="M0 5H10" />,
  not_yet_published: <circle cx="5" cy="5" r="4" stroke-dasharray="1.6 2.6" />,
};

interface WordProps {
  status: MonthStatus;
  /** Other words with the same meaning. */
  children?: ComponentChildren;
}

/** How final a figure is: a mark and its word. */
export const StatusWord = ({ status, children }: WordProps) => (
  <span class="status">
    <StatusMark status={status} />
    <span>{children ?? statusWords[status]}</span>
  </span>
);

/** The status of a row of months: "reported for January 2024 to December 2025, provisional for …". */
export const StatusSummary = ({ months }: { months: readonly CoveredMonth[] }) => (
  <>
    {groupByStatus(months).map(({ status, periods }, index) => (
      <span key={status}>
        {index > 0 && ', '}
        <StatusWord status={status} /> for {formatPeriods(periods)}
      </span>
    ))}
  </>
);

/** Whether a date is laid down in a document or worked out from earlier ones. */
export const CertaintyWord = ({ certainty }: { certainty: 'confirmed' | 'expected' }) => (
  <StatusWord status={certainty === 'confirmed' ? 'reported' : 'provisional'}>
    {certainty === 'confirmed' ? 'fixed' : 'expected'}
  </StatusWord>
);
