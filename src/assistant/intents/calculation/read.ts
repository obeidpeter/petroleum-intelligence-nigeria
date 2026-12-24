// What a question asks about several months of one measure. Undefined for anything else, so that
// another intent, or a refusal, takes the question.
import type {
  Context,
  OperationValue,
  PeriodValue,
  SeriesView,
  Span,
  SpanType,
  TaggedQuestion,
} from '../../contract.ts';
import { groupsBy, inAskedUnit, isVolume, monthsAskedFor } from '../../engine/index.ts';
import { orderOf } from '../../respond/questions.ts';
import { spansOf } from '../../taggers/span.ts';
import { areListed, countWords, monthWords, ruledOut, settledView, unitWords } from '../claims.ts';

/** One time in the question. */
export interface Time {
  /** Absent when the question names none, which means every published month. */
  value?: PeriodValue;
  /** The months, whether published or not, without those that the question leaves out. */
  months: readonly string[];
}

export interface Request {
  measure?: Span<'measure'>;
  /** The figures, in the unit that was asked for. Absent when it is not clear which ones. */
  view?: SeriesView;
  /** The unit for a total. */
  totalIn?: string;
  times: readonly Time[];
  /** The months of all times. */
  months: readonly string[];
  /** The times that the question leaves out. */
  without: readonly PeriodValue[];
  /** What to work out. Nothing in "oil production in 2025". */
  tasks: readonly OperationValue[];
  /** A total is asked for. */
  isSum: boolean;
  by?: 'quarter' | 'year';
  /** "Month by month". */
  isMonthly: boolean;
  /** "The highest average" or "which of 2024 and 2025", and not "the highest and the average". */
  isJoint: boolean;
  /** "The average annual total": one figure, and not one for each year. */
  isAcross: boolean;
  /** "The highest month of each year", and not "the highest year". */
  isMonthOf: boolean;
  /** "Was June the highest month?" */
  focus?: string;
  /** "The highest daily production", which could mean single days. */
  isDaily: boolean;
  uses: Span[];
  words: number[];
}

const offered = /^(max|min|rank|mean|sum|range|threshold)$/;
/** Words that ask for every month in order. "Which months were the highest" asks for a few. */
const inOrder = /^(rank|sort|order|arrang|first$|from$)/;

export function read(question: TaggedQuestion, context: Context): Request | undefined {
  const { tokens } = question;
  const word = (index: number) => tokens[index]?.text ?? '';
  const { isAsked, negating } = ruledOut(question);
  const allOf = <Type extends SpanType>(type: Type) => spansOf(question, type);

  const measures = allOf('measure');
  const [measure] = measures;
  const periods = allOf('period');
  const asked = periods.filter(isAsked);
  const left = periods.filter((span) => !isAsked(span));
  const operations = allOf('operation');
  const lists = operations.flatMap(({ value: { name, by } }) => (name === 'list' && by) || []);
  const isMonthly = lists.includes('month');
  const worked = operations.filter(({ value: { name, by } }) => name !== 'list' || !by);
  // "Which month was the lowest, and how far below the average was it?"
  const isGap = /^(max|min) difference mean$/.test(worked.map(({ value }) => value.name).join(' '));
  const others = isGap ? worked.slice(0, 1) : worked;
  const questions = allOf('question');
  const [unit, ...moreUnits] = allOf('unit');
  if (
    (!measure && !asked.length) ||
    ![...measures, ...operations].every(isAsked) ||
    measures.some(({ value }) => value.ids.join() !== measure?.value.ids.join()) ||
    periods.some(({ value }) => value.form === 'unread') ||
    others.some(({ value }) => !offered.test(value.name)) ||
    moreUnits.length
  )
    return undefined;

  // ---------- What to work out

  const named = (names: RegExp) => others.find(({ value }) => names.test(value.name));
  const extreme = named(/^(max|min|rank)$/);
  const summary = named(/^(mean|sum)$/);
  const limit = named(/^threshold$/);
  /** What has "which month" in front of it. */
  const sought = !!(extreme ?? limit);
  // "At least 1.4 and at most 1.5" is one condition, and not two counts of months. "The average of the
  // months above 1.6" is not the average of all months.
  if (others.findLastIndex(({ value }) => value.limit) > 0) return undefined;
  // Nor is "the average of the highest and the lowest month".
  if (summary && extreme && word(summary.end) === 'of' && summary.start < extreme.start)
    return undefined;
  const speaksOfMonths = (span?: Span) =>
    !!span?.tokens.some((index) => /^month/.test(word(index)));
  const isMonthOf = speaksOfMonths(extreme);
  // "Which year had the most flaring?"
  const year = tokens.find(
    ({ index, text }) => text === 'year' && /^(which|what|best|worst)$/.test(word(index - 1)),
  );
  const [by, ...more] = new Set([
    ...lists.filter((item) => item !== 'month'),
    ...(year && extreme ? ['year' as const] : []),
  ]);
  if (more.length) return undefined;
  const isJoint =
    !!extreme &&
    // "Which of 2024 and 2025 had the highest production?"
    ((!isMonthOf && questions.some(({ value }) => value.word === 'which')) ||
      (!!summary &&
        extreme.start < summary.start &&
        tokens
          .slice(extreme.end, summary.start)
          .every(({ text }) => /^(quarterly|yearly|annual|monthly|daily)$/.test(text))));
  const tasks = others.map(({ value }): OperationValue => {
    if (value.name !== 'rank' || value.count || value.place) return value;
    // "The best and the worst months" are two, and not the best one and a whole ranking.
    if (others.length > 1) return { name: value.order === 'lowest' ? 'min' : 'max' };
    const isAll = isMonthly || tokens.some(({ text }) => inOrder.test(text));
    return isAll ? value : { ...value, count: 3 };
  });

  // ---------- For which figures

  const isSpan = asked.some(({ value }) => !/^(month|latest|before-latest)$/.test(value.form));
  const own = settledView(measure, context);
  const { quantity = '' } = own?.measure ?? {};
  const isAmount = /^(rate|volume)$/.test(quantity);
  // "How much oil in 2025" asks for the volume, and "how much a day" does not.
  if (
    !others.length &&
    !lists.length &&
    isAmount &&
    (unit
      ? isVolume(unit.value) && (isSpan || quantity === 'rate')
      : isSpan && questions.some(({ value }) => /^how-m/.test(value.word)))
  )
    tasks.push({ name: 'sum' });
  if (isGap) tasks.push({ name: 'difference', order: orderOf(tasks[0]) });
  const isSum = tasks.some(({ name }) => name === 'sum');

  // ---------- Which months

  let month: string | undefined;
  let values: (PeriodValue | undefined)[] = asked.map(({ value }) => value);
  if (tasks.length === 1 && extreme && !extreme.value.count && !by) {
    // "Was June the highest month?", and in which time.
    const [single, ...singles] = asked.filter(({ value }) => value.form === 'month');
    if (single?.value.form === 'month' && !singles.length) {
      const isAbout = /^(is|was)$/.test(word(single.start - 1)) || asked.length > 1 || isMonthOf;
      if (!isAbout || extreme.value.name === 'rank') return undefined;
      ({ month } = single.value);
      values = asked.filter((span) => span !== single).map(({ value }) => value);
      // "Was August the best month in 2026?"
      const at = single.tokens.find((index, place) => place && /^20\d\d$/.test(word(index)));
      if (at && !values.length && !single.tokens.includes(at - 1)) {
        const label = word(at);
        values = [{ form: 'span', from: `${label}-01`, to: `${label}-12`, label }];
      }
    }
  }
  const isOne = asked.length === 1 && !isSpan && !month;
  if (
    // "Total oil production in June" is one figure with its volume, see intents/figure.
    (isOne &&
      (by ||
        extreme ||
        named(/^range$/) ||
        (summary?.value.name === 'sum' && summary.end === measure?.start))) ||
    // One month or none, and nothing to work out.
    (!isSpan && asked.length < 2 && !lists.length && !tasks.length) ||
    (!month && !areListed(question, asked)) ||
    (left.length && !asked.length && !tasks.length)
  )
    return undefined;
  // The average of one month is that of its days.
  const isDay = isOne && summary?.value.name === 'mean' && quantity === 'volume' && !unit;
  const settled =
    own &&
    inAskedUnit(
      own,
      isDay ? { per: 'day' } : unit?.value,
      isSum,
      isMonthly || speaksOfMonths(summary),
    );
  if (own ? !settled : unit?.value.unsupported) return undefined;

  const view = settled?.view;
  // "Monthly oil production" is about the last year of it.
  if (!asked.length && !tasks.length && isMonthly && (view?.months.length ?? 0) > 12)
    values = [{ form: 'last', count: 12 }];
  const gone = view ? left.flatMap(({ value }) => monthsAskedFor(value, view)) : [];
  const times = (values.length ? values : [undefined]).map((value): Time => ({
    ...(value ? { value } : {}),
    months: view ? monthsAskedFor(value, view).filter((month) => !gone.includes(month)) : [],
  }));
  const all = times.flatMap((time) => time.months);
  const months = [...new Set(all)].sort();
  // Two times that share months, such as "Q1" and "2026": one of them was meant otherwise.
  if (view && (all.length > months.length || (month && values.length && !months.includes(month))))
    return undefined;

  // "The quarterly average" of one quarter, or "annual production in 2025", is one figure.
  const isOneOf = !!by && !!view && !extreme && groupsBy(by, months).length < 2;
  // But "in barrels a day" is about the average day of it.
  if (isOneOf && isAmount && !tasks.length && (!unit || isVolume(unit.value)))
    tasks.push({ name: 'sum' });

  // ---------- The words of the question

  const isClaimed: Record<string, boolean> = {
    which: sought,
    when: sought,
    'how-many': !!(unit ?? limit) || isSum,
    how: isGap || !!(summary ?? named(/^range$/)),
    'how-much': true,
    'how-much-is': true,
  };
  const uses: Span[] = [
    ...measures,
    ...periods,
    ...operations,
    ...(unit ? [unit] : []),
    ...negating(left),
    ...questions.filter(({ value }) => isClaimed[value.word]),
  ];
  if (view) uses.push(...countWords(question, uses, view));
  const used = new Set(uses.flatMap((span) => span.tokens));
  const words = tokens.flatMap(({ index, text }) =>
    // "Rank the months by production", "months with more than 40 rigs".
    (/^(by|with)$/.test(text) && sought && used.has(index + 1)) ||
    (!!extreme && index === year?.index)
      ? [index]
      : [],
  );
  words.push(...monthWords(question, uses));
  if (view && measure) words.push(...unitWords(question, measure, view));

  return {
    ...(measure ? { measure } : {}),
    ...settled,
    times,
    months,
    without: left.map(({ value }) => value),
    tasks,
    isSum,
    ...(by && !isOneOf ? { by } : {}),
    isMonthly,
    isJoint,
    isMonthOf,
    isAcross:
      quantity === 'volume' &&
      summary?.value.name === 'mean' &&
      operations.some(({ start, value }) => value.by === by && start === summary.end),
    ...(month ? { focus: month } : {}),
    isDaily: !!extreme && quantity === 'rate' && tokens.some(({ text }) => text === 'daily'),
    uses,
    words,
  };
}
