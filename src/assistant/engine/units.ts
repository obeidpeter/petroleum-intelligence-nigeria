// A measure in another unit, so that every calculation works in it as in the published one.
import {
  convert,
  digitsFor,
  fullUnit,
  perDay,
  readableUnit,
  readUnit,
  whyNotConverted,
} from '../../shared/conversion.ts';
import type { Quantity } from '../../shared/measures.ts';
import { daysInMonth } from '../../shared/periods.ts';
import type { Calculation, SeriesView, UnitValue } from '../contract.ts';
import { totalUnit } from './totals.ts';
import { viewOf } from './view.ts';

/** Any number of days, to ask whether a conversion exists at all. */
const someDays = 30;

const isPerTime = (unit: string) => readUnit(unit)?.per === 'day';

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
    Number.isInteger(Number(factor.toFixed(9))) && isPerTime(measure.unit) === isPerTime(unit);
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
  quantity !== 'rate' && quantity !== 'volume' ? quantity : isPerTime(unit) ? 'rate' : 'volume';

/** "In barrels" asks for a volume. "In barrels a day" and "in naira" do not. */
export function isVolume({ unit = '' }: UnitValue = {}): boolean {
  const { dimension = 'money', per } = readUnit(unit) ?? {};
  return dimension !== 'money' && !per;
}

/**
 * A measure in the unit that a question asks for, or as it is when the question names none or the
 * one it has. "Barrels" for a daily rate are barrels a day, and with `isMonthly` those of each month.
 * For a total the view stays as it is, and `totalIn` is the unit for the total. Long numbers get a
 * scale: 52,988,000 litres are 52.99 million. Undefined when there is no exact way, and when the
 * unit is so large that nothing but zeros would be left.
 */
export function inAskedUnit(
  view: SeriesView,
  asked: UnitValue | undefined,
  isTotal: boolean,
  isMonthly = false,
): { view: SeriesView; totalIn?: string } | undefined {
  const { quantity, unit: own, display } = view.measure;
  const { unit, per, unsupported } = asked ?? {};
  // "The price in dollars", "the price per barrel".
  if (!asked || (unit ? own.startsWith(`${unit}/`) : per === 'barrel' && own.endsWith('/barrel')))
    return { view };
  if (unsupported || (!unit && (per !== 'day' || isTotal))) return undefined;
  if (!unit) {
    if (quantity === 'rate') return { view };
    const daily =
      quantity === 'volume' && viewIn(view, display?.perDay ? display.unit : perDay(own));
    return daily ? { view: daily } : undefined;
  }
  if (isTotal) {
    const total = quantity === 'rate' ? totalUnit(own)?.unit : own;
    const totalIn = total && fullUnit(total, unit);
    return totalIn && convert(1, total, totalIn) !== undefined ? { view, totalIn } : undefined;
  }
  const full = fullUnit(own, unit);
  const isDaily = quantity === 'rate' && !isMonthly && isVolume({ unit: full });
  const target = isDaily ? perDay(full) : full;
  const first = viewIn(view, target);
  const largest = Math.max(...[...(first?.points.values() ?? [])].map(({ value }) => value));
  const other = first && viewIn(view, readableUnit(target, largest));
  return other && Number(largest.toFixed(first.measure.digits)) ? { view: other } : undefined;
}

/** A total in another unit. "Barrels" become million barrels when there are many. */
export function totalIn(result: Calculation, unit: string): Calculation {
  const size = result.value === null ? undefined : convert(result.value, result.unit, unit);
  if (size === undefined) return result;
  const own = readableUnit(unit, size);
  if (own === result.unit) return result;
  const value = convert(size, unit, own) ?? size;
  const digits = Math.abs(value) < 1e5 ? Math.max(result.digits, digitsFor(value)) : 0;
  return { ...result, value, unit: own, digits };
}
