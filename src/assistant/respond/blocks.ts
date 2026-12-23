// Ready-made parts of an answer.
import { formatPeriod } from '../../shared/periods.ts';
import { dailyAverage } from '../../shared/units.ts';
import type { Measure } from '../../shared/measures.ts';
import type { Block, Calculation, Cell, Context, Point, SeriesView } from '../contract.ts';
import { latest } from '../engine/index.ts';
import { figure, nameInText, resultText } from './words.ts';

/** The large figure of an answer: one published month. */
export const statOf = (
  { name, unit, digits }: Measure,
  { month, value, status }: Point,
): Block => ({
  type: 'stat',
  label: name,
  value,
  unit,
  digits,
  period: month,
  status,
});

/** The same for several months. Those without a figure are left out. */
export const statsOf = ({ measure, points }: SeriesView, months: readonly string[]): Block[] =>
  months.flatMap((month) => {
    const found = points.get(month);
    return found ? statOf(measure, found) : [];
  });

export const textBlock = (label: string, text: string): Block => ({ type: 'text', label, text });

/** A result that is not a published figure itself, with the words that explain it. */
export function calcOf(label: string, text: string, result: Calculation): Block {
  return {
    type: 'calc',
    label,
    text,
    ...(result.value === null
      ? {}
      : { value: result.value, unit: result.unit, digits: result.digits }),
  };
}

/** For a refusal: the newest figure under its own name, never in the place of the one asked for. */
export function latestMonth(view: SeriesView): Block {
  return view.latest
    ? {
        type: 'text',
        label: 'Latest published month',
        text: `${formatPeriod(view.latest)}: ${resultText(latest(view))}.`,
      }
    : { type: 'text', label: 'Why', text: 'No month of this measure is published yet.' };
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
      digits,
    },
  ];
}

/**
 * The figures behind one or more results as a table: a row for each month asked for, a column for
 * each measure, and an empty cell where a month has no figure.
 */
export function monthsTable(
  label: string,
  results: readonly Calculation[],
  { measures }: Context,
): Block {
  const months = [...new Set(results.flatMap((result) => result.asked))].sort();
  const views = [...new Set(results.flatMap((result) => result.measures))].flatMap(
    (id) => measures.get(id) ?? [],
  );
  return {
    type: 'table',
    label,
    columns: [
      { label: 'Month', kind: 'month' },
      ...views.map(({ measure: { shortName, unit, digits } }) => ({
        label: shortName,
        kind: 'number' as const,
        unit,
        digits,
      })),
    ],
    rows: months.map((month): Cell[] => [
      month,
      ...views.map(({ points }) => points.get(month)?.value ?? null),
    ]),
  };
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
    return { name: nameInText(view.measure), text: figure(point.value, unit, digits) };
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

/** The same for several months, where the view shows the measure in its own unit. */
export const workingsOf = (
  view: SeriesView,
  months: readonly string[],
  context: Context,
): Block[] =>
  context.measures.get(view.measure.id) === view
    ? months.flatMap((month) =>
        workingOf(view.measure, month, context).map((block) => ({
          ...block,
          label: `How ${formatPeriod(month)} is worked out`,
        })),
      )
    : [];
