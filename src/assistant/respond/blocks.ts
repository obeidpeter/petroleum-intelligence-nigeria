// Ready-made parts of an answer.
import { unitInWords } from '../../shared/conversion.ts';
import { formatPeriod } from '../../shared/periods.ts';
import { dailyAverage } from '../../shared/units.ts';
import type { Measure } from '../../shared/measures.ts';
import type {
  Block,
  Calculation,
  Cell,
  Column,
  Context,
  DraftBlock,
  ParsedQuery,
  Point,
  SeriesView,
} from '../contract.ts';
import { newest, mean, viewIn } from '../engine/index.ts';
import { figure, nameInText, textOf } from './words.ts';
import { unique } from '../../shared/unique.ts';

/** For a reply that has no figure and is about no record. */
export const noQuery: ParsedQuery = {
  intent: 'none',
  operation: 'none',
  measures: [],
  periods: [],
  entities: [],
};

/** Empty reading notes when a reply introduces no spelling corrections or ignored words. */
export const noReading = { corrections: [], notUsed: [] } as const;

/** A sentence or block that may be left out: `isPlanned && 'It is planned.'`. */
export type Maybe<Item> = Item | false | undefined | '';

/** A block of the sentences that there are, or none. */
export function sentencesBlock(label: string, ...sentences: Maybe<string>[]): Maybe<DraftBlock> {
  const text = sentences.filter(Boolean).join(' ');
  return text && prose(label, text);
}

/** The large figure of an answer: one published month. */
export const statOf = (
  { name, unit, digits }: Measure,
  { month, value, status }: Point,
  label = name,
): Block => ({
  type: 'stat',
  label,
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

/** The figures of some months under their names: "The highest month". */
export const statsNamed = (view: SeriesView, months: Record<string, string | undefined>): Block[] =>
  Object.entries(months).flatMap(([name, month = '']) => {
    const it = view.points.get(month);
    return it ? [statOf(view.measure, it, `The ${name} month`)] : [];
  });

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

export const prose = (label: string, text: string): Block => ({ type: 'text', label, text });

/** What a measure or a table is about, in the words of the data. */
export const covers = ({ description }: { description: string }): Block =>
  prose('What it covers', description);

/** The fallback is outside the requested period, so its own status belongs beside its value. */
export function latestValue(view: SeriesView): string {
  const result = newest(view);
  const status = result.points[0]?.status;
  return textOf(result) + (status && status !== 'reported' ? ` (${status})` : '');
}

/** For a refusal: the newest figure under its own name, never in the place of the one asked for. */
export function latestMonth(view: SeriesView): Block {
  const { first, latest } = view;
  return first && latest
    ? prose(
        'Latest published month',
        `${formatPeriod(latest)}: ${latestValue(view)}. The figures here begin in ${formatPeriod(first)}.`,
      )
    : prose('Why', 'No month of this measure is published yet.');
}

/** A month in the unit of the headline figures: "1.688 million barrels a day". */
export function inDisplayUnit({ unit, display }: Measure, { month, value }: Point): Block[] {
  if (!display || display.unit === unit) return [];
  const { divisor, digits, perDay } = display;
  const amount = (perDay ? dailyAverage(value, month) : value) / divisor;
  const unitName = unitInWords(display.unit);
  const text = figure(amount, unitName, digits);
  return [
    {
      type: 'calc',
      label: `In ${unitName}`,
      text: perDay
        ? `Divided by the days in ${formatPeriod(month)}, this is ${text}.`
        : `This is ${text}.`,
      value: Number(amount.toFixed(digits)),
      unit: unitName,
      digits,
    },
  ];
}

/** For "the highest daily production", which could mean the best single day. */
export const noSingleDays = prose(
  'Days',
  'The source gives the average day of each month, and no single days.',
);

/**
 * The average day, in the unit of the headline figures, which is written out: "1,642.85 kb/d is
 * 1.643 million barrels a day."
 */
export function dailyLine(view: SeriesView, months: readonly string[]): Block[] {
  const { display, unit, quantity } = view.measure;
  const daily = display && display.unit !== unit ? viewIn(view, display.unit) : undefined;
  if (!daily) return [];
  const result = { ...mean(daily, months), digits: display?.digits ?? 0 };
  const amount = figure(result.value ?? 0, unitInWords(result.unit), result.digits);
  if (quantity !== 'rate') return [calcOf('A day', `On average this is ${amount}.`, result)];
  const own = mean(view, months);
  return [calcOf('A day', `${textOf(own)} is ${amount}.`, own)];
}

/** The column of a table with the figures of a measure. */
export const columnOf = ({
  shortName,
  unit,
  digits,
}: Pick<Measure, 'shortName' | 'unit' | 'digits'>): Column => ({
  label: shortName,
  kind: 'number',
  unit,
  digits,
});

/** A row for each of these months up to the latest one, in the unit of the view. */
export const viewTable = (
  label: string,
  { measure, points, latest = '' }: SeriesView,
  months: readonly string[],
): Block => ({
  type: 'table',
  label,
  columns: [{ label: 'Month', kind: 'month' }, columnOf(measure)],
  rows: months
    .filter((month) => month <= latest)
    .map((month) => [month, points.get(month)?.value ?? null]),
});

/** Months in order of size, the way rank() in engine/ returns them. Equal ones share a place. */
export const placesTable = (label: string, measure: Measure, points: readonly Point[]): Block => ({
  type: 'table',
  label,
  columns: [
    { label: 'Place', kind: 'number', digits: 0 },
    { label: 'Month', kind: 'month' },
    columnOf(measure),
  ],
  rows: points.map(({ month, value }) => [
    points.findIndex((other) => other.value === value) + 1,
    month,
    value,
  ]),
});

/**
 * The figures behind one or more results as a table: a row for each month asked for, a column for
 * each measure, and an empty cell where a month has no figure.
 */
export function monthsTable(
  label: string,
  results: readonly Calculation[],
  { measures }: Context,
): Block {
  const months = results.flatMap((result) => result.asked);
  const ids = unique(results.flatMap((result) => result.measures));
  return viewsTable(
    label,
    ids.flatMap((id) => measures.get(id) ?? []),
    months,
  );
}

/** The same for views that are not in the context, such as one from viewIn(). */
export const viewsTable = (
  label: string,
  views: readonly SeriesView[],
  months: readonly string[],
): Block => ({
  type: 'table',
  label,
  columns: [{ label: 'Month', kind: 'month' }, ...views.map(({ measure }) => columnOf(measure))],
  rows: unique(months)
    .sort()
    .map((month): Cell[] => [
      month,
      ...views.map(({ points }) => points.get(month)?.value ?? null),
    ]),
});

/** How a derived measure came about, with the two figures behind it. Nothing for a stored one. */
export function workingOf(
  { formula, name }: Measure,
  month: string,
  { measures }: Context,
): Block[] {
  if (!formula) return [];
  const read = (id: string) => {
    const view = measures.get(id);
    const own = view?.points.get(month);
    if (!view || !own) throw new Error(`${name} has a figure for ${month}, but ${id} has none`);
    const { unit, digits } = view.measure;
    return { name: nameInText(view.measure), text: figure(own.value, unit, digits) };
  };
  const [first, second] =
    formula.kind === 'share'
      ? [read(formula.part), read(formula.whole)]
      : [read(formula.from), read(formula.minus)];
  const sign = formula.kind === 'share' ? 'divided by' : 'minus';
  return [
    prose(
      'How it is worked out',
      `The source does not publish this figure. It is ${first.name} (${first.text}) ${sign} ${second.name} (${second.text}).`,
    ),
  ];
}

/** The same for several months, where the view shows the measure in its own unit. */
export const workingsOf = (view: SeriesView, months: readonly string[], ctx: Context): Block[] =>
  ctx.measures.get(view.measure.id) === view
    ? months.flatMap((month) =>
        workingOf(view.measure, month, ctx).map((block) => ({
          ...block,
          label: `How ${formatPeriod(month)} is worked out`,
        })),
      )
    : [];
