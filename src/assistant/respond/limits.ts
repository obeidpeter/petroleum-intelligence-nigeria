// A figure in the question that the figures of a measure are compared with: "above 1.7 million
// barrels a day". It is put into their unit, and the reply says how it was read.
import { convert, perDay, unitInWords } from '../../shared/conversion.ts';
import type { OperationValue, SeriesView } from '../contract.ts';
import { mean, viewIn } from '../engine/index.ts';
import { amountText, textOf } from './words.ts';

export interface Limit {
  /** The figures in the unit in which they are compared. */
  view: SeriesView;
  value: number;
  text: string;
  /** What was made of the figure in the question. */
  note?: string;
}

/** Undefined when the limit says nothing about this measure: "above 5 billion naira". */
export function limitFor(
  view: SeriesView,
  limit: OperationValue['limit'],
  months: readonly string[],
): Limit | undefined {
  const { measure } = view;
  const { unit: own, quantity, display } = measure;
  if (limit === 'average') {
    const result = mean(view, months);
    return result.value === null
      ? undefined
      : { view, value: result.value, text: `their average of ${textOf(result)}` };
  }
  if (!limit) return undefined;
  const { value, unit } = limit;
  const written = amountText(value, unit);
  const read = (from: string, note?: string): Limit | undefined => {
    const inOwn = convert(value, from, own);
    if (inOwn === undefined) return undefined;
    const text = amountText(inOwn, own);
    return {
      view,
      value: inOwn,
      text,
      note: note ?? (inOwn === value ? '' : `${written} is ${text}.`),
    };
  };
  if (!unit) {
    // The unit in which such a figure is possible at all: "1,500" is no 1,500 million barrels.
    const values = [...view.points.values()].map((point) => point.value);
    const from = [own, display?.unit ?? '', 'barrels/d'].find((name) => {
      const inOwn = convert(value, name, own) ?? 0;
      return inOwn >= Math.min(...values) / 3 && inOwn <= Math.max(...values) * 3;
    });
    if (!from) return undefined;
    return read(
      from,
      from === own ? '' : `${written} was read as ${amountText(value, unitInWords(from))}.`,
    );
  }
  if (own.startsWith(`${unit}/`)) return read(own);
  const direct = read(unit);
  if (direct) return direct;
  const daily = perDay(unit);
  if (quantity === 'rate')
    return read(
      daily,
      `The figures are for a day, so ${written} was read as ${amountText(value, daily)}.`,
    );
  const other = quantity === 'volume' && viewIn(view, unit);
  return other
    ? { view: other, value, text: written, note: 'Each month was divided by its days.' }
    : undefined;
}
