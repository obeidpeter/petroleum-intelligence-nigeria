// Several months of one measure: the figures themselves, the highest, the lowest, a ranking, an
// average, a total, the gap, and the months above or below a figure. By month, quarter or year.
//
//   read.ts       what the question asks, or nothing when it is for another intent
//   parts.ts      one calculation in words and blocks
//   groups.ts     the same for each quarter or year, or for each of several times
//   threshold.ts  the months above or below a figure
//   ask.ts        questions back
import { formatCount } from '../../../shared/format.ts';
import { formatPeriod, formatPeriods } from '../../../shared/periods.ts';
import type { Context, Draft, IntentModule, ParsedQuery, SeriesView } from '../../contract.ts';
import { collect, overall, range, rank } from '../../engine/index.ts';
import {
  covers,
  latestMonth,
  noSingleDays,
  statOf,
  statsNamed,
  prose,
  viewTable,
} from '../../respond/blocks.ts';
import { extremeOf, orderOf } from '../../respond/questions.ts';
import {
  groupText,
  headline,
  listOf,
  monthText,
  nameInText,
  periodsText,
  placedText,
  placeText,
  textOf,
} from '../../respond/words.ts';
import { verdictOn } from '../claims.ts';
import { certain, weak } from '../confidence.ts';
import { askWhen, askWhichMeasure } from './ask.ts';
import { acrossPart, groupedPart, groupsOf } from './groups.ts';
import { average, longestTable, partFor, totalPart, type Part } from './parts.ts';
import { read, type Request } from './read.ts';

const calculation: IntentModule = {
  priority: 65,

  score(q, ctx) {
    const request = read(q, ctx);
    if (!request) return null;
    const { view, uses, words } = request;
    return {
      score: view ? certain : weak,
      reason: 'several months of one measure',
      uses,
      words,
    };
  },

  run(q, ctx) {
    const request = read(q, ctx);
    if (!request) return null;
    const { view, times, isSum, by, focus, months } = request;
    if (!view) return askWhichMeasure(request, ctx);
    if (isSum && !by && !times.some(({ value }) => value)) return askWhen(request, view);
    const sought = focus ? [focus] : months;
    if (!sought.some((month) => view.points.has(month))) return nothingFor(request, view, sought);
    const parts = partsFor(request, view, ctx);
    return parts ? draftOf(parts, request, view) : null;
  },
};
export default calculation;

function partsFor(request: Request, view: SeriesView, ctx: Context): Part[] | undefined {
  const { tasks, times, by, months, isJoint, focus, totalIn } = request;
  if (focus) return [placeOf(focus, request, view)];
  if (request.across) {
    const part = acrossPart(request, view, ctx);
    return part && [part];
  }
  const isPicked = tasks.some(({ name }) => !/^(mean|sum)$/.test(name));
  const hasSpans = times.length > 1 && times.some(({ value }) => value?.form !== 'month');
  if (by || (hasSpans && (!isPicked || isJoint))) {
    const part = groupedPart(request, view, ctx);
    return part && [part];
  }
  if (!tasks.length) return [allOf(request, view, ctx)];
  const parts = tasks
    // "The highest average month" is the highest month, because the figures are averages already.
    .filter(({ name }) => !isJoint || name !== 'mean')
    .map((task) => partFor(task, view, months, ctx, totalIn))
    .map((part, at) =>
      part && tasks[at]?.name === 'threshold'
        ? { ...part, text: `${verdictOf(request, part)}${part.text}` }
        : part,
    );
  return parts.every((part) => !!part) ? parts : undefined;
}

/** "Yes" or "no", unless some months are and the question does not say whether it means all. */
function verdictOf({ wants }: Request, { results }: Part): string {
  const [{ value: count, points } = { value: 0, points: [] }] = results;
  const isAll = count === points.length;
  if (!wants) return '';
  return isAll || (count && wants === 'any') ? 'yes, ' : !count || wants === 'every' ? 'no, ' : '';
}

/** The months as they are, with what they come to. */
function allOf(request: Request, view: SeriesView, ctx: Context): Part {
  const { times, months, isMonthly, status } = request;
  const { measure } = view;
  const isShare = measure.quantity === 'share';
  // "Gas flared each month" is not about the total.
  const isTotal = measure.quantity === 'volume' && !isMonthly;
  const base = isTotal
    ? totalPart(view, months)
    : average(view, months, isShare ? overall(view, months, ctx) : undefined);
  const { points } = collect(view, months);
  const isLong = points.length > longestTable;
  const isDated = points.length === 1 || (times.length < 5 && isList(request));
  const { lowest, highest } = range(view, months);
  const table = viewTable('By month', view, months);
  return {
    operation: points.length === 1 ? 'point' : isShare ? 'share' : 'range',
    isDated,
    text: `${verdictOn(status, points)}${
      isDated
        ? listOf(points.map((item) => monthText(measure, item)))
        : `${base.text} ${isTotal ? 'in total' : isShare ? '' : 'on average'}`.trim()
    }`,
    blocks: isDated
      ? [table]
      : [
          ...base.blocks,
          ...(isLong
            ? [
                ...statsNamed(view, {
                  highest: highest[0],
                  lowest: lowest[0],
                  last: points.at(-1)?.month,
                }),
                ...(groupedPart({ ...request, by: 'year' }, view, ctx)?.blocks ?? []),
                prose('Every month', 'Ask for one year to see its months.'),
              ]
            : [
                prose(
                  'Lowest and highest',
                  `From ${placedText(view, lowest)} to ${placedText(view, highest)}.`,
                ),
                table,
              ]),
        ],
    results: base.results,
  };
}

/** "Was June the highest month?" */
function placeOf(month: string, { tasks, months }: Request, view: SeriesView): Part {
  const order = orderOf(tasks[0]);
  const { ranked, ...result } = rank(view, months, Infinity, order);
  const own = ranked.filter((item) => item.month === month);
  const place = ranked.findIndex(({ value }) => value === own[0]?.value) + 1;
  const others = result.months.filter((item) => item !== month);
  return {
    operation: extremeOf(order),
    text: `${formatPeriod(month)} was the ${placeText(place, order)} of ${formatCount(ranked.length, 'month')}`,
    blocks: [
      ...own.map((item) => statOf(view.measure, item)),
      ...(others.length
        ? [
            prose(
              place === 1 ? 'With the same figure' : `The ${order}`,
              `${textOf(result)} in ${formatPeriods(others)}.`,
            ),
          ]
        : []),
    ],
    results: [{ ...result, months: [month, ...others] }],
  };
}

/** The months in words, by the names that they have: "2025", "January to November 2026". */
const whenText = (request: Request, view: SeriesView, months: readonly string[]): string =>
  request.focus || isList(request)
    ? formatPeriods(months)
    : listOf(groupsOf({ times: request.times, months }).map((group) => groupText(group, view)));
const isList = ({ times }: Request) => times.every(({ value }) => value?.form === 'month');

/** How the question was read. "Highest month for crude oil only, 2025 without June 2025." */
const readAs = (
  operation: ParsedQuery['operation'],
  { times, without, focus }: Request,
  view: SeriesView,
  months: readonly string[],
  subject = (name: string) => name,
): Pick<Draft, 'reading' | 'query'> => ({
  reading: `${headline(
    subject(nameInText({ shortName: view.measure.name })),
    periodsText(
      times.map(({ value }) => value),
      without,
      view,
    ),
  )}.`,
  query: {
    intent: 'series',
    operation,
    measures: [view.measure.id],
    periods: [
      ...months,
      ...(focus ? [focus] : []),
      // A month that is named stands in the reply, also when it is not published.
      ...times.flatMap(({ value }) => (value?.form === 'month' ? value.month : [])),
    ],
    entities: [],
  },
});

function draftOf(parts: readonly Part[], request: Request, view: SeriesView): Draft {
  const { measure } = view;
  const { months, by, isMonthly, isDaily, isSum, tasks } = request;
  const published = months.filter((month) => view.points.has(month));
  const [first] = parts as [Part];
  const isMany = parts.length > 1;
  const isRange = isMany && parts.every(({ operation }) => /^m(ax|in)$/.test(operation));
  const subject = (name: string) =>
    isMany ? name : [first.head, name, first.tail].filter(Boolean).join(' ');
  const base = readAs(isRange ? 'range' : first.operation, request, view, published, subject);
  const when = !isMany && first.isDated ? '' : whenText(request, view, published);
  const results = parts.flatMap((part) => part.results);
  const refusal = results.find(({ value }) => value === null)?.refusal;
  if (refusal) {
    return {
      ...base,
      kind: 'not_covered',
      title: `${headline(measure.name, when)}: ${isSum ? 'no total' : 'no such month'}`,
      blocks: [prose('Why', refusal), ...(isSum ? average(view, months).blocks : [])],
      results: [...results, ...average(view, months).results],
    };
  }
  const text = isMany
    ? listOf(parts.map((part) => `${part.name ?? ''} ${part.text}`.trim()))
    : first.text;
  return {
    ...base,
    kind: 'answer',
    title: `${headline(subject(nameInText(measure)), when)}: ${text}`,
    blocks: [
      ...parts.flatMap((part) => part.blocks),
      ...(isMonthly && tasks.length && !by && published.length <= longestTable
        ? [viewTable('By month', view, months)]
        : []),
      ...(isDaily ? [noSingleDays] : []),
      covers(measure),
    ],
    results,
  };
}

/** None of the months has a figure. The coverage line says why. */
const nothingFor = (request: Request, view: SeriesView, months: readonly string[]): Draft => ({
  ...readAs('range', request, view, months),
  kind: 'not_covered',
  title: `${view.measure.name}: no figures for ${whenText(request, view, months)}`,
  blocks: [latestMonth(view)],
  results: [
    {
      // "Was December the best month in 2026?" is about the other months as well.
      ...collect(view, request.times[0]?.value ? request.months : months),
      value: null,
    },
  ],
});
