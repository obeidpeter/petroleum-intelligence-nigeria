// Ready-made parts of an answer.
import { formatPeriod } from '../../shared/periods.ts';
import { dailyAverage } from '../../shared/units.ts';
import type { Measure } from '../../shared/measures.ts';
import type { Block, Calculation, Context, Point } from '../contract.ts';
import { figure, lowerFirst } from './words.ts';

/** The large figure of an answer: one published month. */
export const statOf = ({ name, unit }: Measure, { month, value, status }: Point): Block => ({
  type: 'stat',
  label: name,
  value,
  unit,
  period: month,
  status,
});

/** A result that is not a published figure itself, with the words that explain it. */
export function calcOf(label: string, text: string, result: Calculation): Block {
  return {
    type: 'calc',
    label,
    text,
    ...(result.value === null ? {} : { value: result.value, unit: result.unit }),
  };
}

/** A month in the unit of the headline figures: "1,687.71 kb/d is 1.688 m b/d." */
export function inDisplayUnit({ unit, display }: Measure, { month, value }: Point): Block[] {
  if (!display || display.unit === unit) return [];
  const { divisor, digits, perDay } = display;
  const amount = (perDay ? dailyAverage(value, month) : value) / divisor;
  const text = figure(amount, display.unit, digits);
  return [
    {
      type: 'calc',
      label: `In ${display.unit}`,
      text: perDay
        ? `Divided by the days in ${formatPeriod(month)}, this is ${text}.`
        : `This is ${text}.`,
      value: Number(amount.toFixed(digits)),
      unit: display.unit,
    },
  ];
}

/** How a derived measure came about, with the two figures behind it. Nothing for a stored one. */
export function workingOf(
  { formula, name }: Measure,
  month: string,
  { measures }: Context,
): Block[] {
  if (!formula) return [];
  const read = (id: string) => {
    const view = measures.get(id);
    const point = view?.points.get(month);
    if (!view || !point) throw new Error(`${name} has a figure for ${month}, but ${id} has none`);
    const { unit, digits } = view.measure;
    return { name: lowerFirst(view.measure.name), text: figure(point.value, unit, digits) };
  };
  const [first, second] =
    formula.kind === 'share'
      ? [read(formula.part), read(formula.whole)]
      : [read(formula.from), read(formula.minus)];
  const sign = formula.kind === 'share' ? 'divided by' : 'minus';
  return [
    {
      type: 'text',
      label: 'How it is worked out',
      text: `The source does not publish this figure. It is ${first.name} (${first.text}) ${sign} ${second.name} (${second.text}).`,
    },
  ];
}
