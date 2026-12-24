// The same calculation for each of several figures: the highest month of oil and of gas, or what
// changed in both. The results stand side by side and are never put together.
import { addMonths, formatPeriods, spanName } from '../../../shared/periods.ts';
import type {
  Block,
  Calculation,
  Context,
  Draft,
  Operation,
  OperationValue,
} from '../../contract.ts';
import {
  collect,
  compare,
  newest,
  max,
  min,
  monthsAskedFor,
  point,
  rank,
  trend,
} from '../../engine/index.ts';
import { calcOf, statOf, prose } from '../../respond/blocks.ts';
import { changeText, headline, listOf, textOf, sayResult, capital } from '../../respond/words.ts';
import {
  byMonth,
  missingBlocks,
  nameOf,
  namesOf,
  replyOf,
  rhythm,
  summaryBlock,
  summaryOf,
  summaryWord,
  timeOf,
  titleTime,
  type Part,
} from '../figures.ts';
import type { Request } from './read.ts';
import { unique } from '../../../shared/unique.ts';

/** What one calculation says about one measure. */
interface Finding {
  part: Part;
  results: Calculation[];
  /** Empty when there is no result. */
  text: string;
  blocks: Block[];
  name: Operation;
  /** "Highest", for the title. */
  word: string;
  /** The time, when it is not that of the measure: "June 2026 to July 2026". */
  time: string;
  /** Why nothing can be compared: "no figure for June 2024". */
  lacks?: string;
}

/** More months than this are a page of their own, which the reply links. */
const inTable = 24;

export function forEach({ parts, operations, isYesNo }: Request, ctx: Context): Draft | null {
  // Asked for one of them, a percentage is what the other is compared by.
  const percentFirst = operations.some(({ percent }) => percent);
  const found = parts.flatMap((part) =>
    part.operations.flatMap((operation) => work(part, operation, ctx, percentFirst) ?? []),
  );
  // "Grew more" is two words for one calculation.
  const findings = found.filter(
    ({ part, text }, at) =>
      found.findIndex((item) => item.part === part && item.text === text) === at,
  );
  if (!findings.length) return null;
  const results = findings.flatMap((finding) => finding.results);
  const months = unique(results.flatMap((result) => result.asked)).sort();
  const names = namesOf(parts);
  const when = titleTime(parts) ?? '';
  const words = unique(findings.map(({ word }) => word));
  const missing = new Set<Part>(
    parts.filter(({ view }) => !months.some((month) => view.points.has(month))),
  );
  const shown = findings.filter(({ text }) => text);
  const lacking = findings.flatMap(({ part, lacks }) =>
    lacks ? `. ${capital(nameOf(part))} cannot be compared: ${lacks}` : [],
  );

  // One time and one calculation stand before the figures, several stand with each of them.
  const [time, ...times] = new Set(shown.map((finding) => finding.time));
  const isChange = words[0] === 'Change';
  const before = [
    words.length > 1 || isChange ? '' : words[0],
    times.length ? '' : isChange ? time : when,
  ];
  const said = shown.map(({ part, word, text, time: own }) =>
    together(
      words.length > 1 ? word.toLowerCase() : '',
      nameOf(part),
      text,
      times.length ? `${isChange ? 'from' : 'in'} ${own}` : '',
    ),
  );
  // "Was the highest month for oil also the highest for gas?"
  const [first, second, ...others] = shown;
  const isSame =
    isYesNo && first && second && !others.length && /^(max|min)$/.test(first.name)
      ? first.results[0]?.months?.some((month) => second.results[0]?.months?.includes(month))
      : undefined;
  const verdict = isSame === undefined ? '' : isSame ? 'Yes. ' : 'No. ';
  return replyOf(parts, ctx, {
    kind: shown.length ? 'answer' : 'not_covered',
    title: shown.length
      ? verdict +
        capital([before.filter(Boolean).join(', '), listOf(said)].filter(Boolean).join(': ')) +
        lacking.join('')
      : headline(`No result for ${names}`, when),
    reading: headline(`${listOf(words).toLowerCase()}: ${names}`, when || formatPeriods(months)),
    operation: findings[0]?.name ?? 'list',
    blocks: [
      ...findings.flatMap(({ part, blocks }) => (missing.has(part) ? [] : blocks)),
      ...missingBlocks([...missing]),
      ...(shown.length && months.length > 1 && months.length <= inTable
        ? [byMonth(parts, months)]
        : []),
    ],
    results,
  });
}

const together = (...words: string[]) => words.filter(Boolean).join(' ');

function work(
  part: Part,
  operation: OperationValue,
  ctx: Context,
  percentFirst: boolean,
): Finding | undefined {
  const { view, months } = part;
  const { name, order = 'highest', count = months.length } = operation;
  const own = { part, name: name as Operation, time: timeOf(part) };
  if (name === 'max' || name === 'min') {
    const placed = (name === 'max' ? max : min)(view, months);
    const word = name === 'max' ? 'Highest' : 'Lowest';
    return {
      ...own,
      word,
      results: [placed],
      text: placed.value === null ? '' : `${textOf(placed)} (${formatPeriods(placed.months)})`,
      blocks: placed.points
        .filter(({ month }) => placed.months.includes(month))
        .map((item) => ({ ...statOf(view.measure, item), label: `${word}: ${view.measure.name}` })),
    };
  }
  if (name === 'rank') {
    const { ranked, ...result } = rank(view, months, count, order);
    const list = ranked.map(
      ({ month, value }) => `${textOf({ ...result, value })} (${formatPeriods([month])})`,
    );
    return {
      ...own,
      word: capital(order),
      results: [result],
      text: list[0] ?? '',
      blocks: list.length ? [prose(capital(nameOf(part)), `${listOf(list)}.`)] : [],
    };
  }
  if (name === 'mean' || name === 'sum') {
    const summary = summaryOf(part, ctx, undefined, name);
    const { result, by } = summary;
    return {
      ...own,
      word: summaryWord[name],
      results: [result],
      text: result.value === null ? '' : `${textOf(result)}${rhythm(view, by)}`,
      blocks: [summaryBlock(summary)],
    };
  }
  return /^(trend|compare|difference)$/.test(name)
    ? movement(part, operation, ctx, percentFirst)
    : undefined;
}

/** From one time to another: two months, the ends of a span, or the month before. */
function movement(
  part: Part,
  { name, against }: OperationValue,
  ctx: Context,
  percentFirst: boolean,
): Finding {
  const { view, months } = part;
  const [from, to] = endsOf(part, against, ctx, name === 'difference');
  const change = compare(from, to);
  const [a, b] = [from, to].map(({ asked }) => spanName(asked));
  const text = change.value === null ? '' : changeText(change, { percentFirst });
  const single = from.value === null ? a : to.value === null ? b : undefined;
  const lacks =
    single &&
    (from.asked.length > 1
      ? `no month has a figure in both ${a} and ${b}`
      : `no figure for ${single}`);
  const run = name === 'trend' && months.length > 2 ? trend(view, months) : undefined;
  const course =
    run && run.value !== null
      ? ` Of the ${run.rises + run.falls} changes from one month to the next, ${run.rises} went up and ${run.falls} down.`
      : '';
  return {
    part,
    name: name as Operation,
    word: 'Change',
    time: `${a} to ${b}`,
    // Between the ends lie months that the question names as well. The table shows them.
    results: [from, to, run ?? { ...collect(view, months), value: null }],
    text,
    ...(lacks ? { lacks } : {}),
    blocks: [
      calcOf(
        `Change in ${nameOf(part)}`,
        text
          ? `${textOf(from)} in ${a}, ${textOf(to)} in ${b}: ${text}.${course}`
          : lacks
            ? `Nothing can be compared: ${lacks}.`
            : sayResult(change),
        percentFirst ? { ...change, value: change.percent ?? null, unit: '%', digits: 2 } : change,
      ),
    ],
  };
}

function endsOf(
  part: Part,
  against: OperationValue['against'],
  ctx: Context,
  isGrowth: boolean,
): [Calculation, Calculation] {
  const { view, periods, months } = part;
  const summary = (own: readonly string[]) => summaryOf({ ...part, months: own }, ctx).result;
  const [only, ...others] = periods;
  if (only?.value.form === 'span' && only.value.ends && !others.length) {
    const [first, last] = only.value.ends.map((end) => monthsAskedFor(end, view));
    if (first && last) return [summary(first), summary(last)];
  }
  // "Growth in 2025" is that on the year before, over the months that have a figure in both.
  if (isGrowth && only?.value.form === 'span' && only.value.label && !others.length) {
    const back = months.length;
    const before = months.map((month) => addMonths(month, -back));
    const both = months.filter(
      (month, at) => view.points.has(month) && view.points.has(before[at]!),
    );
    if (!both.length) return [{ ...collect(view, before), value: null }, summary(months)];
    return [summary(both.map((month) => addMonths(month, -back))), summary(both)];
  }
  const [first, last = view.latest] = [months[0], months.at(-1)];
  if (last === undefined) return [newest(view), newest(view)];
  if (first === undefined || first === last)
    return [point(view, addMonths(last, against === 'year-before' ? -12 : -1)), point(view, last)];
  // The ends of "2026" are the first and the last month that are published.
  const own = months.filter((month) => view.points.has(month));
  return periods.some(({ value }) => value.form !== 'month') && own.length > 1
    ? [
        { ...point(view, own[0] as string), asked: [own[0] as string] },
        point(view, own.at(-1) as string),
      ]
    : [point(view, first), point(view, last)];
}
