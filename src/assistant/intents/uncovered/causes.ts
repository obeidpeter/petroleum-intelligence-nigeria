// "Why did gas production fall in July?" The site has no causes of its own. It says what happened,
// which may be the opposite, and what the publisher gives as the reason, if it gives one.
import { byId } from '../../../shared/by-id.ts';
import {
  addMonths,
  daysInMonth,
  formatPeriod,
  formatPeriods,
  periodRange,
  spanName,
} from '../../../shared/periods.ts';
import type {
  Calculation,
  Context,
  Draft,
  DraftBlock,
  ParsedQuery,
  PeriodValue,
  SeriesView,
  Span,
  TaggedQuestion,
} from '../../contract.ts';
import { account } from '../../account/index.ts';
import {
  compare,
  max,
  mean,
  min,
  monthsAskedFor,
  point,
  type Direction,
} from '../../engine/index.ts';
import { prose } from '../../respond/blocks.ts';
import {
  changeText,
  fromTo,
  measureInText,
  textOf,
  sentencesOf,
  capital,
} from '../../respond/words.ts';
import { spansOf, indexesOf, hasWord } from '../../taggers/span.ts';
import { unique } from '../../../shared/unique.ts';

type Pair = readonly [readonly string[], readonly string[]];

/** A change that the question names, with every word of the question taken into account. */
export interface ChangeAsked {
  view: SeriesView;
  /** The two months, in order. */
  from: string;
  to: string;
  /** What the question says that the figure did. Absent for "why was it low?" */
  claimed?: 'up' | 'down';
  /** "Was higher than", where the other one is "rose". */
  isComparison: boolean;
  /** Which way "low" or "high" leans. */
  level?: 'up' | 'down';
  /** "From 2024 to 2025": the averages are compared, and no single months. */
  spans?: Pair;
  /** Set for a whole year, which can also be compared with the year before. */
  year?: string;
  /** The question names no month. */
  isOpen: boolean;
  uses: Span[];
  words: number[];
}

/** "Production was low": a judgement, which the operations tagger marks as not offered. */
const levels = new Map([
  ...['low', 'poor', 'weak', 'bad'].map((word) => [word, 'down'] as const),
  ...['high', 'strong'].map((word) => [word, 'up'] as const),
]);
const causeWords = /^(cause|caused|causes|reason|reasons|because|behind|explain|so|very|too)$/;

const isWhy = (span: Span) => span.type === 'question' && span.value.word === 'why';
const isChange = (span: Span) =>
  span.type === 'operation' && /^(difference|trend|compare|ratio)$/.test(span.value.name);

/** "Why does the figure differ from the report?" is about two figures, see reconciliation/. */
const isAboutFigures =
  /^(differ|reconcil|match|conflict|disagree|discrepan|revis|provisional|missing)/;

/** Whether a question that no topic was found in still asks why a figure changed. */
export const asksForCause = ({ spans, tokens }: TaggedQuestion): boolean =>
  spans.some(isWhy) &&
  !hasWord(tokens, isAboutFigures) &&
  spans.some(({ type }) => type === 'measure') &&
  spans.some(isChange);

/** Undefined when a part of the question was not understood, such as the name of a company. */
export function readChange(q: TaggedQuestion, ctx: Context): ChangeAsked | undefined {
  const isAsked =
    q.spans.some((span) => span.type === 'topic' && span.value.ids[0] === 'causes') ||
    asksForCause(q);
  const measures = spansOf(q, 'measure');
  const ids = new Set(measures.flatMap(({ value }) => value.ids));
  const [id = ''] = ids;
  const view = ctx.measures.get(id);
  if (!isAsked || ids.size !== 1 || !view?.latest || spansOf(q, 'polarity').length)
    return undefined;

  const operations = spansOf(q, 'operation').filter(
    (span) =>
      isChange(span) || span.tokens.every((index) => levels.has(q.tokens[index]?.text ?? '')),
  );
  const periods = spansOf(q, 'period');
  if (periods.length > 2 || periods.some(({ value }) => value.form === 'unread')) return undefined;
  const topics = spansOf(q, 'topic').filter(({ value }) => value.ids[0] === 'causes');
  const uses = [...measures, ...operations, ...periods, ...topics, ...q.spans.filter(isWhy)];
  const words = indexesOf(
    q.tokens.filter(({ text: word }) => causeWords.test(word) || levels.has(word)),
  );
  if (account(q, { uses, words }).blocking.length) return undefined;

  const spans = spansOfTime(periods, q);
  const ends = monthsOf(periods, operations, view);
  if (!ends) return undefined;
  const claim = operations.flatMap(({ value }) => value.direction ?? [])[0];
  const isComparison =
    operations.some(({ value }) => value.name === 'compare' && value.direction) &&
    periods.length === 2;
  // In "lower in June than in May", June is what was low.
  const [first = '', second = ''] = periods.map(({ value }) =>
    value.form === 'month' ? value.month : value.form === 'span' ? value.from : '',
  );
  const isTurned = isComparison && first < second;
  const level = q.tokens.flatMap(({ text: word }) => levels.get(word) ?? [])[0];
  const [only] = periods;
  const year = yearIn(only?.value);
  return {
    view,
    ...ends,
    ...(claim ? { claimed: isTurned ? (claim === 'up' ? 'down' : 'up') : claim } : {}),
    ...(level ? { level } : {}),
    isComparison,
    ...(year ? { year } : {}),
    ...(spans ? { spans } : {}),
    isOpen: !periods.length,
    uses,
    words,
  };
}

const yearIn = (value: PeriodValue | undefined) =>
  value?.form === 'span' ? /^20\d\d$/.exec(value.label ?? '')?.[0] : undefined;

/**
 * Two years, halves or quarters, in order, each as its months: "from 2024 to 2025", "lower in Q3 than
 * in Q2", "higher in 2025".
 */
function spansOfTime(
  [one, other]: readonly Span<'period'>[],
  { tokens }: TaggedQuestion,
): Pair | undefined {
  const year = other ? undefined : yearIn(one?.value);
  if (year && hasWord(tokens, /^(higher|lower|more|less)$/))
    return [monthsOfYear(Number(year) - 1), monthsOfYear(year)];
  const ends = other
    ? [one?.value, other.value]
    : one?.value.form === 'span'
      ? (one.value.ends ?? [])
      : [];
  const [first, second] = ends
    .map((value) => (value?.form === 'span' ? periodRange(value.from, value.to) : []))
    .toSorted((a, b) => ((a[0] ?? '') < (b[0] ?? '') ? -1 : 1));
  const isPair = first && second && first.length > 1 && first.length === second.length;
  return isPair && first[0] !== second[0] ? [first, second] : undefined;
}

const monthsOfYear = (year: number | string) => periodRange(`${year}-01`, `${year}-12`);

/** The two months between which it changed. */
function monthsOf(
  periods: readonly Span<'period'>[],
  operations: readonly Span<'operation'>[],
  view: SeriesView,
): { from: string; to: string } | undefined {
  const sizes = periods.map(({ value }) => monthsAskedFor(value, view).length);
  // "Why is 2025 higher than last month"
  if (new Set(sizes).size > 1) return undefined;
  const months = periods.flatMap(({ value }) => monthsAskedFor(value, view));
  const { latest = '' } = view;
  const [first, last] = [months.toSorted()[0], months.toSorted().at(-1)];
  if (!first || !last)
    return periods.length ? undefined : { from: monthBefore(latest, view), to: latest };
  if (first !== last) {
    // A span may reach past the published months: "since June", "in 2026".
    const published = months.filter((month) => view.points.has(month)).toSorted();
    const [from = first, to = last] = [published[0], published.at(-1)];
    return periods.length === 2 || from === to ? { from: first, to: last } : { from, to };
  }
  const isYear = operations.some(({ value }) => value.against === 'year-before');
  return { from: addMonths(first, isYear ? -12 : -1), to: first };
}

const monthBefore = (month: string, { months }: SeriesView) =>
  months.at(months.indexOf(month) - 1) ?? month;

/** Notes in which the publisher, or its own list, says why a figure moved. */
const givesReason =
  /\b(links the|because|comes from the list|went on standby|were active|had only started|cannot be compared)\b/;
const verbs = { up: 'rose', down: 'fell', unchanged: 'did not change' };
const denials = {
  up: { change: 'did not rise', comparison: 'was not higher' },
  down: { change: 'did not fall', comparison: 'was not lower' },
};

export function explainChange(asked: ChangeAsked, ctx: Context): Draft {
  const { view, from, to, spans, claimed, level, isComparison, isOpen } = asked;
  const { measure } = view;
  const names = spans?.map(spanName);
  const [earlier, later] = (spans?.map((months) => mean(view, months)) ?? [
    point(view, from),
    point(view, to),
  ]) as [Calculation, Calculation];
  const change = compare(earlier, later);
  const topic = byId(ctx.data.topics, 'causes');
  const query: ParsedQuery = {
    intent: 'none',
    operation: 'difference',
    measures: [measure.id],
    periods: spans?.flat() ?? [from, to],
    entities: [],
  };
  const name = `${names ? 'the average of ' : ''}${measureInText(measure)}`;
  const time = names?.join(' to ') ?? fromTo(from, to);
  const reading = `Why ${name} changed from ${time}${isOpen ? ', the latest published month' : ''}.`;
  const refused = {
    kind: 'not_covered',
    reading,
    results: [change],
    query: { ...query, ...(topic ? { topic: topic.id } : {}) },
  } as const;
  const { direction } = change;
  if (change.value === null || !direction)
    return {
      ...refused,
      title: `No ${names ? '' : 'figure for '}${name.replace('the ', '')} ${names ? `for ${earlier.value === null ? names[0] : names[1]}` : `in ${formatPeriods(change.missing)}`}`,
      blocks: [
        prose(
          'Why',
          `Without it there is no change to explain. ${notesOnMissing(view, change.missing)}`.trim(),
        ),
      ],
    };

  const isNext = !names && addMonths(from, 1) === to;
  const place = isNext ? `in ${formatPeriod(to)}` : `from ${time}`;
  const said = `${capital(name)} ${verbs[direction]} ${place}`;
  // "2026" is January to November as long as December is not published.
  const [first, second] = [earlier, later].map(({ missing, used }, index) =>
    names && !missing.length ? names[index] : formatPeriods(used),
  );
  const happened = [
    prose(
      'What happened',
      `From ${names ? 'an average of ' : ''}${textOf(earlier)} in ${first} to ${textOf(later)} in ${second}: ${changeText(change)}.${names ? '' : extremeNote(asked)}`,
    ),
    ...(names ? [] : [...perDay(asked, direction), ...yearly(asked)]),
  ];
  const note = isNext ? view.points.get(to)?.note : undefined;
  const isWrong = claimed !== undefined && claimed !== direction;
  const why =
    note && !isWrong ? sentencesOf(note).find((sentence) => givesReason.test(sentence)) : '';
  if (note && why)
    return {
      kind: 'answer',
      title: `${said}. ${why.replace(/\.$/, '')}`,
      reading,
      query: { ...query, intent: 'series' },
      blocks: [prose('What the records say', note), ...happened],
      results: [change],
    };
  const denial = claimed && denials[claimed][isComparison && !names ? 'comparison' : 'change'];
  return {
    ...refused,
    title: isWrong
      ? isComparison && !names
        ? `${capital(name)} ${denial} in ${formatPeriod(to)} than in ${formatPeriod(from)}, but ${verbs[direction]}`
        : `${capital(name)} ${denial} ${place}, but ${verbs[direction]}`
      : level && level !== direction
        ? `This site has no reason for the level of ${name} in ${formatPeriod(to)}`
        : `${said}. ${note && /gives no reason|does not say why/.test(note) ? 'The source gives no reason' : 'This site has no reason for it'}`,
    blocks: [...happened, ...(topic ? [prose('Why', reasonFor(topic.reason, asked))] : [])],
    links: (topic?.nearest ?? []).filter(
      ({ to: link, label }) => isAbout(label, asked) && /^sources\//.test(link),
    ),
  };
}

/** Whether a sentence names no other year than the question. "In each month of 2025" does. */
const isAbout = (words: string, { from, to, view }: ChangeAsked): boolean => {
  const years = words.match(/\b20\d\d\b/g) ?? [];
  const own = [from.slice(0, 4), to.slice(0, 4)];
  return (
    !years.length ||
    (years.some((year) => own.includes(year)) && view.measure.group.startsWith('Oil'))
  );
};

/** The reason of the topic, without what it says about years that were not asked for. */
const reasonFor = (reason: string, asked: ChangeAsked): string =>
  sentencesOf(reason)
    .filter((sentence) => isAbout(sentence, asked))
    .join(' ');

const notesOnMissing = ({ measure }: SeriesView, missing: readonly string[]): string => {
  const notes = measure.months.flatMap(({ period, note }) =>
    note && missing.includes(period) ? note : [],
  );
  return unique(notes).join(' ');
};

/** Whether the month that is called low is the lowest of its year. */
function extremeNote({ view, to, level }: ChangeAsked): string {
  const year = to.slice(0, 4);
  const months = view.months.filter((month) => month.startsWith(year));
  if (!level || months.length < 3) return '';
  const found = (level === 'down' ? min : max)(view, months);
  return found.months.includes(to)
    ? ` It is the ${level === 'down' ? 'lowest' : 'highest'} published month of ${year}.`
    : '';
}

/** A volume is smaller in a short month. Per day, gas in February may have gone up. */
function perDay({ view, from, to }: ChangeAsked, direction: Direction): DraftBlock[] {
  const [a, b] = [daysInMonth(from), daysInMonth(to)];
  const { quantity, unit } = view.measure;
  if (quantity !== 'volume' || a === b) return [];
  const daily = (month: string): Calculation => {
    const own = point(view, month);
    return { ...own, unit: `${unit} a day`, value: (own.value ?? 0) / daysInMonth(month) };
  };
  const change = compare(daily(from), daily(to));
  const isSame = change.direction === direction;
  return [
    prose(
      'Per day',
      `${formatPeriod(from)} has ${a} days and ${formatPeriod(to)} has ${b}. Per day, the figure went from ${textOf(daily(from))} to ${textOf(daily(to))}: ${changeText(change)}.${isSame ? '' : ` So the number of days explains why the month as a whole ${verbs[direction]}.`}`,
    ),
  ];
}

/** "Why did it fall in 2025?" may be about the average of the year. */
function yearly({ view, year }: ChangeAsked): DraftBlock[] {
  if (!year) return [];
  const [earlier, own] = [Number(year) - 1, year].map((it) =>
    mean(view, periodRange(`${it}-01`, `${it}-12`)),
  ) as [Calculation, Calculation];
  if (earlier.missing.length || own.missing.length) return [];
  return [
    prose(
      'The year before',
      `The average for ${year} was ${textOf(own)}, against ${textOf(earlier)} for ${Number(year) - 1}: ${changeText(compare(earlier, own))}.`,
    ),
  ];
}
