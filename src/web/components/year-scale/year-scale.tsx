import { parsePeriod } from '../../../shared/periods.ts';

/**
 * The years above or below a row of months, as a scale of filled and open blocks. The row has to
 * begin in January and to end in December.
 */
export function YearScale({ from, to }: { from: string; to: string }) {
  const [first, last] = [parsePeriod(from), parsePeriod(to)];
  if (first.month !== 1 || last.month !== 12 || first.year > last.year)
    throw new RangeError(`${from} to ${to} are not whole years`);
  return (
    <div class="year-scale" aria-hidden="true">
      {Array.from({ length: last.year - first.year + 1 }, (_, index) => (
        <span key={index}>{first.year + index}</span>
      ))}
    </div>
  );
}
