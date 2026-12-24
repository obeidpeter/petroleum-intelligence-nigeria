// How a question about one measure was read, as something that the reader can change. Another choice
// becomes a question in plain words again, so whatever the page shows can be asked, sent and cited.
import type { AskResponse } from '../../../assistant/contract.ts';
import {
  formatPeriod,
  addMonths,
  monthsBetween,
  periodRange,
  isPeriod,
} from '../../../shared/periods.ts';
import { questionFor } from '../../../shared/words.ts';
import type { ChangeField } from '../../components/answer/change.tsx';

/** A measure to choose. */
export interface Choice {
  id: string;
  name: string;
  /** The name inside a sentence. The assistant knows it. */
  inText: string;
  group: string;
  /** The first and the last month with a figure. */
  from: string;
  to: string;
}

const shows = {
  each: 'Every month',
  mean: 'Average',
  max: 'Highest month',
  min: 'Lowest month',
  sum: 'Total',
} as const;
type Show = keyof typeof shows;

export type Reading =
  /** One month. `against` is empty, "month", "year" or the other month. */
  | { measure: string; month: string; against: string }
  /** Several months in a row. */
  | { measure: string; show: Show; from: string; to: string };

const byOperation: Readonly<Partial<Record<string, Show>>> = {
  range: 'each',
  trend: 'each',
  mean: 'mean',
  max: 'max',
  min: 'min',
  sum: 'sum',
};

type Read = Pick<AskResponse['query'], 'intent' | 'operation' | 'measures' | 'periods'>;

/**
 * The reading behind an answer, or nothing when it does not fit into these fields: a question about
 * two measures, for example. `missing` are the months that were asked for and have no figure.
 */
export function readingOf(
  query: Read | undefined,
  missing: readonly string[],
  choices: readonly Choice[],
): Reading | undefined {
  if (query?.intent !== 'series') return undefined;
  const [measure = '', another] = query.measures;
  if (another !== undefined || !choices.some(({ id }) => id === measure)) return undefined;
  const months = [...new Set([...query.periods, ...missing])].sort();
  const [first, second] = months;
  const last = months.at(-1);
  if (!first || !last) return undefined;

  if (months.length === 1 && ['point', 'latest'].includes(query.operation))
    return { measure, month: first, against: '' };
  if (months.length === 2 && second && ['compare', 'difference'].includes(query.operation))
    return { measure, month: second, against: relation(first, second) };
  const show = byOperation[query.operation];
  // A gap means that the question named some months and not a span.
  const isSpan = monthsBetween(first, last) + 1 === months.length && months.length > 1;
  return show && isSpan ? { measure, show, from: first, to: last } : undefined;
}

const steps: Readonly<Record<string, number>> = { month: -1, year: -12 };

const relation = (earlier: string, later: string): string =>
  Object.keys(steps).find((name) => addMonths(later, steps[name] ?? 0) === earlier) ?? earlier;

const monthAgainst = (month: string, against: string): string =>
  against in steps ? addMonths(month, steps[against] ?? 0) : against;

/** The question that asks for a reading. A test asks one of each kind for every measure. */
export function questionOf(reading: Reading, choices: readonly Choice[]): string {
  const inText = choices.find(({ id }) => id === reading.measure)?.inText ?? reading.measure;
  // questionFor() writes the name inside the sentence itself.
  const single = (month: string) => questionFor({ shortName: inText }, month);
  if ('month' in reading) {
    const { month, against } = reading;
    if (!against) return single(month);
    const [from, to] = [monthAgainst(month, against), month].sort() as [string, string];
    return `How did ${inText} change from ${formatPeriod(from)} to ${formatPeriod(to)}?`;
  }
  const { show, from, to } = reading;
  if (from === to) return single(from);
  const span = `from ${formatPeriod(from)} to ${formatPeriod(to)}`;
  switch (show) {
    case 'mean':
      return `What was the average of ${inText} ${span}?`;
    case 'sum':
      return `What was the total of ${inText} ${span}?`;
    case 'max':
      return `In which month was ${inText} highest ${span}?`;
    case 'min':
      return `In which month was ${inText} lowest ${span}?`;
    default:
      return `What are the figures for ${inText} ${span}?`;
  }
}

/** The reading after a field was changed. Every other field keeps its value where it can. */
export function changeReading(
  reading: Reading,
  name: string,
  value: string,
  choices: readonly Choice[],
): Reading {
  const next = { ...reading, [name]: value } as Reading;
  const choice = choices.find(({ id }) => id === next.measure);
  if (!choice) return reading;
  if (name === 'measure') {
    // Another measure can begin later or end earlier.
    const inside = (month: string) =>
      month < choice.from ? choice.from : month > choice.to ? choice.to : month;
    if ('month' in next) {
      const month = inside(next.month);
      const against = isPeriod(next.against) ? inside(next.against) : next.against;
      return { ...next, month, against: against === month ? '' : against };
    }
    return { ...next, from: inside(next.from), to: inside(next.to) };
  }
  if ('month' in next) return next.against === next.month ? { ...next, against: '' } : next;
  // The field that was not touched gives way.
  if (next.from > next.to)
    return name === 'from' ? { ...next, to: value } : { ...next, from: value };
  return next;
}

/** The same from the fields of a form that was sent without a script. */
export function readingIn(form: URLSearchParams, choices: readonly Choice[]): Reading | undefined {
  const fields = Object.fromEntries(form);
  const { measure = '', month = '', against = '', show = '', from = '', to = '' } = fields;
  if (!choices.some(({ id }) => id === measure)) return undefined;
  if (isPeriod(month)) {
    const isKnown = isPeriod(against) || Object.hasOwn(steps, against);
    return { measure, month, against: isKnown && against !== month ? against : '' };
  }
  if (!Object.hasOwn(shows, show) || !isPeriod(from) || !isPeriod(to)) return undefined;
  const [first, last] = [from, to].sort() as [string, string];
  return { measure, show: show as Show, from: first, to: last };
}

/** The fields that show a reading and change it. */
export function fieldsOf(reading: Reading, choices: readonly Choice[]): ChangeField[] {
  const choice = choices.find(({ id }) => id === reading.measure);
  if (!choice) return [];
  const groups = [...new Set(choices.map(({ group }) => group))];
  const measure: ChangeField = {
    name: 'measure',
    label: 'Figure',
    value: reading.measure,
    options: groups.map((group) => ({
      group,
      options: choices
        .filter((other) => other.group === group)
        .map(({ id, name }) => ({ value: id, label: name })),
    })),
  };
  const month = (name: string, label: string, value: string): ChangeField => ({
    name,
    label,
    value,
    // The newest first. A month outside of the figures stands there when it was asked for.
    options: [...new Set([...periodRange(choice.from, choice.to), value])]
      .sort()
      .reverse()
      .map((period) => ({ value: period, label: formatPeriod(period) })),
  });
  if ('month' in reading) {
    const { month: own, against } = reading;
    const other = isPeriod(against) ? [{ value: against, label: formatPeriod(against) }] : [];
    return [
      measure,
      month('month', 'Month', own),
      {
        name: 'against',
        label: 'Compared with',
        value: against,
        options: [
          { value: '', label: 'nothing' },
          { value: 'month', label: 'the month before' },
          { value: 'year', label: 'a year earlier' },
          ...other,
        ],
      },
    ];
  }
  const { show, from, to } = reading;
  // A price or a number of rigs has no total, so it is offered only where somebody has asked for it.
  const offered = (Object.keys(shows) as Show[]).filter((it) => it !== 'sum' || show === 'sum');
  return [
    measure,
    {
      name: 'show',
      label: 'Show',
      value: show,
      options: offered.map((value) => ({ value, label: shows[value] })),
    },
    month('from', 'From', from),
    month('to', 'To', to),
  ];
}
