// A measure in another unit, so that every calculation works in it as in the published one.
import { convert, digitsFor, readUnit, whyNotConverted } from '../../shared/conversion.ts';
import type { Quantity } from '../../shared/measures.ts';
import { daysInMonth } from '../../shared/periods.ts';
import type { SeriesView } from '../contract.ts';
import { viewOf } from './view.ts';

/** Any number of days, to ask whether a conversion exists at all. */
const someDays = 30;

const isRate = (unit: string) => readUnit(unit)?.per === 'day';

/** How many digits of the largest figure are published: 6 for 1,716.74. */
const digitsIn = (largest: number, decimals: number): number =>
  largest === 0 ? 1 : Math.max(1, Math.floor(Math.log10(largest)) + 1 + decimals);

/**
 * Every figure of a measure in another unit. A daily rate becomes the volume of its month and the
 * other way round, with the days of that month. Undefined where there is no exact way, and then
 * whyNotConverted() says why.
 *
 * The result has at most one digit more than the source, but at least four: 46.9 million litres are
 * 295,000 barrels and not 294,992.
 */
export function viewIn(view: SeriesView, unit: string): SeriesView | undefined {
  const { measure } = view;
  if (unit === measure.unit) return view;
  if (whyNotConverted(measure.unit, unit, someDays)) return undefined;
  const largestOf = (values: Iterable<number>) =>
    [...values].reduce((largest, value) => Math.max(largest, Math.abs(value)), 0);

  const published = digitsIn(
    largestOf([...view.points.values()].map(({ value }) => value)),
    measure.digits,
  );
  // Only another scale: 1,716.74 thousand is 1.71674 million, and no digit is new.
  const factor = Math.log10(convert(1, measure.unit, unit, someDays) as number);
  const isScale =
    Number.isInteger(Number(factor.toFixed(9))) && isRate(measure.unit) === isRate(unit);
  const digits = isScale ? published : Math.max(4, published + 1);
  const inUnit = (value: number, month: string) =>
    Number(
      (convert(value, measure.unit, unit, daysInMonth(month)) as number).toPrecision(
        Math.max(digits, isScale ? 12 : 0),
      ),
    );
  const months = measure.months.map((month) =>
    month.value === null ? month : { ...month, value: inUnit(month.value, month.period) },
  );
  const largest = largestOf(months.map(({ value }) => value ?? 0));
  const converted = {
    ...measure,
    unit,
    quantity: quantityIn(measure.quantity, unit),
    digits: Math.min(digitsFor(largest), Math.max(0, digits - digitsIn(largest, 0))),
    months,
  };
  // The unit for headlines is that of the published figures.
  delete converted.display;
  return viewOf(converted);
}

const quantityIn = (quantity: Quantity, unit: string): Quantity =>
  quantity !== 'rate' && quantity !== 'volume' ? quantity : isRate(unit) ? 'rate' : 'volume';
