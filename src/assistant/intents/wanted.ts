// The unit that a visitor wants a figure in. "Barrels a day" and "barrels" are different figures of
// the same month, so what the words leave open is said in the reply and not decided in silence.
import {
  fullUnit,
  perDay,
  readableUnit,
  readUnit,
  whyNotConverted,
} from '../../shared/conversion.ts';
import type { SeriesView, UnitValue } from '../contract.ts';
import { viewIn } from '../engine/index.ts';

/** Any number of days, to ask whether a conversion exists at all. */
const someDays = 30;

export interface Wanted {
  /** The measure in this unit: for a daily rate, still a daily rate. */
  view?: SeriesView;
  /** The volume of whole months, when a daily rate was asked for in a unit without "a day". */
  volume?: SeriesView;
  /** Why there is no figure in this unit, as a sentence. */
  refusal?: string;
}

/**
 * The measure in the unit of the question. `months` are those that the reply is about: their figures
 * decide whether "litres" are written as million litres. Undefined when the words do not fit the
 * measure at all, such as "per barrel" for rigs.
 */
export function inWantedUnit(
  view: SeriesView,
  { unit, per }: UnitValue,
  months: readonly string[],
): Wanted | undefined {
  const { measure } = view;
  const own = readUnit(measure.unit);
  if (unit === undefined) {
    if (per === own?.per && per !== undefined) return { view };
    if (per !== 'day' || measure.quantity !== 'volume') return undefined;
    const daily = viewIn(
      view,
      measure.display?.perDay ? measure.display.unit : perDay(measure.unit),
    );
    return daily && { view: daily };
  }
  // "The oil price in dollars" is the price as it stands.
  const wanted = readUnit(unit);
  if (measure.quantity === 'price' && own && wanted?.name === own.name && !wanted?.per)
    return { view };
  const full = fullUnit(measure.unit, unit);
  const refusal = whyNotConverted(measure.unit, full, someDays);
  if (refusal !== undefined) return { refusal };
  const readable = (to: string) => {
    const converted = viewIn(view, to);
    const largest = Math.max(0, ...months.map((month) => converted?.points.get(month)?.value ?? 0));
    return viewIn(view, readableUnit(to, largest)) as SeriesView;
  };
  return measure.quantity === 'rate' && readUnit(full)?.per === undefined
    ? { view: readable(perDay(full)), volume: readable(full) }
    : { view: readable(full) };
}
