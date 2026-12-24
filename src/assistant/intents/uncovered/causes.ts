// "Why did gas production fall in July?" The site has no causes of its own. It says what happened,
// which may be the opposite, and what the publisher gives as the reason, if it gives one.
import {
  addMonths,
  daysInMonth,
  formatPeriod,
  formatPeriods,
  periodRange,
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
import { textBlock } from '../../respond/blocks.ts';
import {
  changeText,
  fromTo,
  measureInText,
  resultText,
  sentencesOf,
  upperFirst,
} from '../../respond/words.ts';
import { spansOf } from '../../taggers/span.ts';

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
  years?: readonly [string, string];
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
  !tokens.some(({ text: word }) => isAboutFigures.test(word)) &&
  spans.some(({ type }) => type === 'measure') &&
  spans.some(isChange);

/** Undefined when a part of the question was not understood, such as the name of a company. */
export function readChange(question: TaggedQuestion, context: Context): ChangeAsked | undefined {
  const isAsked =
    question.spans.some((span) => span.type === 'topic' && span.value.ids[0] === 'causes') ||
    asksForCause(question);
  const measures = spansOf(question, 'measure');
  const ids = new Set(measures.flatMap(({ value }) => value.ids));
  const [id = ''] = ids;
  const view = context.measures.get(id);
  if (!isAsked || ids.size !== 1 || !view?.latest || spansOf(question, 'polarity').length)
    return undefined;

  const operations = spansOf(question, 'operation').filter(
    (span) =>
      isChange(span) ||
      span.tokens.every((index) => levels.has(question.tokens[index]?.text ?? '')),
  );
  const periods = spansOf(question, 'period');
  if (periods.length > 2 || periods.some(({ value }) => value.form === 'unread')) return undefined;
  const topics = spansOf(question, 'topic').filter(({ value }) => value.ids[0] === 'causes');
  const uses = [...measures, ...operations, ...periods, ...topics, ...question.spans.filter(isWhy)];
  const words = question.tokens
    .filter(({ text: word }) => causeWords.test(word) || levels.has(word))
    .map(({ index }) => index);
  if (account(question, { uses, words }).blocking.length) return undefined;

  const years = yearsOf(periods, question);
  const ends = monthsOf(periods, operations, view);
  if (!ends) return undefined;
  const claim = operations.flatMap(({ value }) => value.direction ?? [])[0];
  const isComparison =
    operations.some(({ value }) => value.name === 'compare' && value.direction) &&
    periods.length === 2;
  // In "lower in June than in May", June is what was low.
  const [first, second] = periods.map(({ value }) => value);
  const isTurned =
    isComparison &&
    first?.form === 'month' &&
    second?.form === 'month' &&
    first.month < second.month;
  const level = question.tokens.flatMap(({ text: word }) => levels.get(word) ?? [])[0];
  const [only] = periods;
  const year = yearIn(only?.value);
  return {
    view,
    ...ends,
    ...(claim ? { claimed: isTurned ? (claim === 'up' ? 'down' : 'up') : claim } : {}),
    ...(level ? { level } : {}),
    isComparison,
    ...(year ? { year } : {}),
    ...(years ? { years } : {}),
    isOpen: !periods.length,
    uses,
    words,
  };
}

const yearIn = (value: PeriodValue | undefined) =>
  value?.form === 'span' ? /^20\d\d$/.exec(value.label ?? '')?.[0] : undefined;

/** Two years, in order: "from 2024 to 2025", "higher in 2025 than in 2024", "higher in 2025". */
function yearsOf(
  [one, other]: readonly Span<'period'>[],
  { tokens }: TaggedQuestion,
): [string, string] | undefined {
  const only = other ? undefined : yearIn(one?.value);
  if (only && tokens.some(({ text: word }) => /^(higher|lower|more|less)$/.test(word)))
    return [String(Number(only) - 1), only];
  const ends = other
    ? [one?.value, other.value]
    : one?.value.form === 'span'
      ? (one.value.ends ?? [])
      : [];
  const [first, second] = ends.map(yearIn).toSorted();
  return first && second && first !== second ? [first, second] : undefined;
}

/** The two months between which it changed. */
function monthsOf(
  periods: readonly Span<'period'>[],
  operations: readonly Span<'operation'>[],
  view: SeriesView,
): { from: string; to: string } | undefined {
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

export function explainChange(asked: ChangeAsked, context: Context): Draft {
  if (asked.years) return explainYears(asked, asked.years, context);
  const { view, from, to, claimed, level, isComparison, isOpen } = asked;
  const { measure } = view;
  const change = compare(point(view, from), point(view, to));
  const topic = context.data.topics.find(({ id }) => id === 'causes');
  const query: ParsedQuery = {
    intent: 'none',
    operation: 'difference',
    measures: [measure.id],
    periods: [from, to],
    entities: [],
  };
  const name = measureInText(measure);
  const reading = `Why ${name} changed from ${fromTo(from, to)}${isOpen ? ', the latest published month' : ''}.`;
  const refused = { kind: 'not_covered', reading, results: [change] } as const;
  const { direction } = change;
  if (change.value === null || !direction)
    return {
      ...refused,
      title: `No figure for ${name} in ${formatPeriods(change.missing)}`,
      query: { ...query, ...(topic ? { topic: topic.id } : {}) },
      blocks: [
        textBlock(
          'Why',
          `Without it there is no change to explain. ${notesOnMissing(view, change.missing)}`.trim(),
        ),
      ],
    };

  const isNext = addMonths(from, 1) === to;
  const place = isNext ? `in ${formatPeriod(to)}` : `from ${fromTo(from, to)}`;
  const said = `${upperFirst(name)} ${verbs[direction]} ${place}`;
  const happened = [
    textBlock(
      'What happened',
      `From ${resultText(point(view, from))} in ${formatPeriod(from)} to ${resultText(point(view, to))} in ${formatPeriod(to)}: ${changeText(change)}.${extremeNote(asked)}`,
    ),
    ...perDay(asked, direction),
    ...yearly(asked),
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
      blocks: [textBlock('What the records say', note), ...happened],
      results: [change],
    };
  const denial = claimed && denials[claimed][isComparison ? 'comparison' : 'change'];
  return {
    ...refused,
    title: isWrong
      ? isComparison
        ? `${upperFirst(name)} ${denial} in ${formatPeriod(to)} than in ${formatPeriod(from)}, but ${verbs[direction]}`
        : `${upperFirst(name)} ${denial} ${place}, but ${verbs[direction]}`
      : level && level !== direction
        ? `This site has no reason for the level of ${name} in ${formatPeriod(to)}`
        : `${said}. ${note && /gives no reason|does not say why/.test(note) ? 'The source gives no reason' : 'This site has no reason for it'}`,
    query: { ...query, ...(topic ? { topic: topic.id } : {}) },
    blocks: [...happened, ...(topic ? [textBlock('Why', reasonFor(topic.reason, asked))] : [])],
    links: (topic?.nearest ?? []).filter(
      ({ to: link, label }) => isAbout(label, asked) && /^sources\//.test(link),
    ),
  };
}

/** Why the average of a year differs from that of another. */
function explainYears(
  asked: ChangeAsked,
  years: readonly [string, string],
  context: Context,
): Draft {
  const { view, claimed } = asked;
  const name = measureInText(view.measure);
  const months = years.map((year) => periodRange(`${year}-01`, `${year}-12`));
  const [earlier, later] = months.map((own) => mean(view, own)) as [Calculation, Calculation];
  const change = compare(earlier, later);
  const topic = context.data.topics.find(({ id }) => id === 'causes');
  const { direction } = change;
  const isWrong = claimed !== undefined && direction !== undefined && claimed !== direction;
  const time = `from ${years.join(' to ')}`;
  // "2026" is January to November as long as December is not published.
  const [first, second] = [earlier, later].map(({ missing, used }, index) =>
    missing.length ? formatPeriods(used) : years[index],
  );
  return {
    kind: 'not_covered',
    title: !direction
      ? `No average of ${name} for ${earlier.value === null ? years[0] : years[1]}`
      : isWrong
        ? `The average of ${name} ${denials[claimed].change} ${time}, but ${verbs[direction]}`
        : `The average of ${name} ${verbs[direction]} ${time}. This site has no reason for it`,
    reading: `Why the average of ${name} changed ${time}.`,
    query: {
      intent: 'none',
      operation: 'difference',
      measures: [view.measure.id],
      periods: months.flat(),
      entities: [],
      ...(topic ? { topic: topic.id } : {}),
    },
    blocks: [
      ...(direction
        ? [
            textBlock(
              'What happened',
              `The average was ${resultText(earlier)} for ${first} and ${resultText(later)} for ${second}: ${changeText(change)}.`,
            ),
          ]
        : []),
      ...(topic ? [textBlock('Why', reasonFor(topic.reason, asked))] : []),
    ],
    results: [change],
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
  return [...new Set(notes)].join(' ');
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
    textBlock(
      'Per day',
      `${formatPeriod(from)} has ${a} days and ${formatPeriod(to)} has ${b}. Per day, the figure went from ${resultText(daily(from))} to ${resultText(daily(to))}: ${changeText(change)}.${isSame ? '' : ` So the number of days explains why the month as a whole ${verbs[direction]}.`}`,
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
    textBlock(
      'The year before',
      `The average for ${year} was ${resultText(own)}, against ${resultText(earlier)} for ${Number(year) - 1}: ${changeText(compare(earlier, own))}.`,
    ),
  ];
}
