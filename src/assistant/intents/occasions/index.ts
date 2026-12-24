// The first, the last or every month in which something was so: "when did oil production last fall",
// "when did domestic gas sales first go over 70,000 MMSCF", "in which months were gas exports below
// domestic gas sales". Months above a figure, without "first" or "last", are for calculation/.
import { oncePer } from '../../../shared/once.ts';
import { formatPeriod, formatPeriods } from '../../../shared/periods.ts';
import type {
  Block,
  Calculation,
  Context,
  Draft,
  IntentModule,
  Score,
  SeriesView,
  TaggedQuestion,
} from '../../contract.ts';
import { collect, compare, monthsAskedFor, point, stepsOf } from '../../engine/index.ts';
import { calcOf, covers, prose, statOf } from '../../respond/blocks.ts';
import { limitFor } from '../../respond/limits.ts';
import { limitText } from '../../respond/questions.ts';
import { isActivity } from '../../lexicon/roots.ts';
import { capital, changeText, headline, nameInText, textOf } from '../../respond/words.ts';
import { spansOf, wordsOf } from '../../taggers/span.ts';
import { refuted, settledView, unitWords } from '../claims.ts';
import { certain } from '../confidence.ts';

type End = 'first' | 'last' | undefined;

/** One month in which it was so. */
interface Occasion {
  month: string;
  /** What was so in it: "70,442.91 MMSCF", "down 29.32 kb/d (1.71%) on September 2026". */
  text: string;
  blocks: readonly Block[];
}

/** A condition on the months of a question. */
interface Condition {
  view: SeriesView;
  /** "Oil and condensate fell", "domestic gas sales were above 70,000 MMSCF". */
  says(when: string): string;
  /** The months that can be judged, and those in which it was so. */
  judged: readonly string[];
  found: readonly Occasion[];
  results: readonly Calculation[];
  note?: string;
}

/** Of these, "last" and "first" say which month. "Last year" is a time and has a span of its own. */
const lasts = /^(last|latest|recent|recently)$/;
const firsts = /^(first|earliest)$/;
/** Words that say nothing else when one month is sought. */
const around =
  /^(pump|pumped|most|time|times|occasion|month|months|ever|one|single|in|from|to|the|next|was|it|that|than|go|went|gone|get|got)$/;

/** Longer lists are not read. */
const longest = 24;

/** score() and run() need the same work. */
const plans = oncePer<TaggedQuestion, { plan?: { score: Score; draft: Draft } | null }>(() => ({}));
const planFor = (q: TaggedQuestion, ctx: Context) => (plans(q).plan ??= makePlan(q, ctx) ?? null);

const occasions: IntentModule = {
  priority: 68,
  score: (q, ctx) => planFor(q, ctx)?.score ?? null,
  run: (q, ctx) => planFor(q, ctx)?.draft ?? null,
};
export default occasions;

function makePlan(q: TaggedQuestion, ctx: Context) {
  const words = wordsOf(q);
  const isMonthSought =
    /\b(when|(which|what) months?|what (is|was) the (first|last|latest|most recent|earliest) (month|time|occasion))\b/.test(
      words,
    );
  if (!isMonthSought || spansOf(q, 'topic').length || spansOf(q, 'place').length) return undefined;

  const operations = spansOf(q, 'operation');
  const [operation, ...others] = operations;
  const measures = spansOf(q, 'measure');
  // "The most recent month" is read here, and not as the newest one.
  const periods = spansOf(q, 'period');
  const times = periods.filter(({ value }) => value.form !== 'latest');
  const [time, ...moreTimes] = times;
  const { isAsked } = refuted(q);
  if (
    others.length ||
    moreTimes.length ||
    (time && !/^(span|last|all)$/.test(time.value.form)) ||
    ![...measures, ...times, ...operations].every(isAsked) ||
    spansOf(q, 'question').some(({ value }) => !/^(when|which|what)$/.test(value.word))
  )
    return undefined;
  const taken = new Set(times.flatMap(({ tokens }) => tokens));
  const free = q.tokens.filter(({ index }) => !taken.has(index));
  const isLast = free.some(({ text }) => lasts.test(text));
  const isFirst = free.some(({ text }) => firsts.test(text));
  if (isLast && isFirst) return undefined;
  const end: End = isLast ? 'last' : isFirst ? 'first' : undefined;

  const views = measures.map((span) => settledView(span, ctx));
  if (views.length < 1 || views.length > 2 || views.some((view) => !view?.latest)) return undefined;
  const [view, other] = views as [SeriesView, SeriesView | undefined];
  const months = monthsAskedFor(time?.value, view);
  // Another publisher has the same figure for more years.
  const older = time ? undefined : ctx.measures.get(olderBy.get(view.measure.id) ?? '');
  const side = sideOf(q, operation?.value.direction, measures[1]?.start);
  const condition = other
    ? side && above(view, other, side, months)
    : operation?.value.name === 'threshold'
      ? end && limited(view, operation.value, months, older)
      : operation?.value.name === 'difference' &&
          operation.value.direction &&
          !operation.value.against
        ? moved(view, operation.value.direction, months)
        : undefined;
  if (!condition) return undefined;

  const read = free.flatMap(({ index, text }) =>
    around.test(text) ||
    lasts.test(text) ||
    firsts.test(text) ||
    sides.test(text) ||
    isActivity(text)
      ? index
      : [],
  );
  const [measure] = measures;
  return {
    score: {
      score: certain,
      reason: `the ${end ?? 'months'} in which it was so`,
      uses: [...measures, ...periods, ...operations, ...spansOf(q, 'question')],
      words: [...read, ...(measure ? unitWords(q, measure, view) : [])],
    },
    draft: draftOf(condition, end),
  };
}

/** Crude oil starts in 2024 at NUPRC and in 2021 at the Central Bank, which repeats it rounded. */
const olderBy = new Map([['crude', 'crude-cbn']]);

const sides = /^(above|over|below|under|beneath)$/;
/** "Higher than" is an operation. "Below" is one only before a number. */
function sideOf(q: TaggedQuestion, direction?: 'up' | 'down', at = 0): 'up' | 'down' | undefined {
  const before = q.tokens
    .slice(Math.max(0, at - 2), at)
    .map(({ text }) => text)
    .join(' ');
  if (direction) return direction;
  if (/\b(above|over)\b/.test(before)) return 'up';
  return /\b(below|under|beneath)\b/.test(before) ? 'down' : undefined;
}

/** Months in which one figure was higher or lower than another. */
function above(
  view: SeriesView,
  other: SeriesView,
  side: 'up' | 'down',
  months: readonly string[],
): Condition | undefined {
  if (view.measure.unit !== other.measure.unit) return undefined;
  const both = months.filter((month) => view.points.has(month) && other.points.has(month));
  const word = side === 'up' ? 'higher' : 'lower';
  const pairs = both.map((month) => ({
    month,
    change: compare(point(other, month), point(view, month)),
  }));
  return {
    view,
    says: (when) => `${nameOf(view)} ${isMany(view)} ${when}${word} than ${nameOf(other)}`,
    judged: both,
    found: pairs
      .filter(({ change }) => change.direction === side)
      .map(({ month }) => ({
        month,
        text: `${textOf(point(view, month))} against ${textOf(point(other, month))}`,
        blocks: [view, other].flatMap((own) => statIn(own, month)),
      })),
    results: [collect(view, both), collect(other, both)].map((basis) => ({
      ...basis,
      value: null,
    })),
  };
}

/** Months in which a figure rose or fell. */
function moved(view: SeriesView, side: 'up' | 'down', months: readonly string[]): Condition {
  const steps = stepsOf(view, months);
  return {
    view,
    says: (when) => `${nameOf(view)} ${when}${side === 'up' ? 'rose' : 'fell'}`,
    judged: steps.map(({ to }) => to.month),
    found: steps
      .filter(({ direction }) => direction === side)
      .map((step) => ({
        month: step.to.month,
        text: `${changeText(step)} on ${formatPeriod(step.from.month)}`,
        blocks: [step.to.month, step.from.month].flatMap((month) => statIn(view, month)),
      })),
    results: [{ ...collect(view, months), value: null }],
    note: 'Each month is compared with the month before it.',
  };
}

/** Months above or below a figure. */
function limited(
  view: SeriesView,
  task: Parameters<typeof limitText>[0],
  asked: readonly string[],
  /** Read when no month of the first one fits. */
  older?: SeriesView,
): Condition | undefined {
  const own = conditionOf(view, task, asked);
  const second = older && !own?.found.length ? conditionOf(older, task, older.months) : undefined;
  if (!own || !older || !second?.found.length) return own;
  const { judged, note = '' } = own;
  return {
    ...second,
    // The one that was asked for has been looked at as well.
    results: [...second.results, ...own.results],
    note: `${note} ${capital(nameOf(view))}, which starts in ${formatPeriod(judged[0] ?? '')} on this site, has no such month. These figures reach further back.`.trim(),
  };
}

function conditionOf(
  view: SeriesView,
  task: Parameters<typeof limitText>[0],
  months: readonly string[],
): Condition | undefined {
  const limit = limitFor(view, task.limit, months);
  if (!limit) return undefined;
  const { view: own, value: line, text, note } = limit;
  const { points } = collect(own, months);
  const isSo = (value: number) =>
    (task.orEqual && value === line) || (task.side === 'below' ? value < line : value > line);
  return {
    view: own,
    says: (when) => `${nameOf(own)} ${isMany(own)} ${when}${limitText(task, text)}`,
    judged: points.map(({ month }) => month),
    found: points
      .filter(({ value }) => isSo(value))
      .map(({ month }) => ({
        month,
        text: textOf(point(own, month)),
        blocks: statIn(own, month),
      })),
    results: [{ ...collect(own, months), value: null }],
    ...(note ? { note } : {}),
  };
}

/** The whole name, because "domestic gas" does not say that it is about sales. */
const nameOf = ({ measure }: SeriesView) => nameInText({ shortName: measure.name });
const isMany = (view: SeriesView) => (/s$|^days /i.test(nameOf(view)) ? 'were' : 'was');

const statIn = (view: SeriesView, month: string): Block[] => {
  const own = view.points.get(month);
  return own ? [statOf(view.measure, own)] : [];
};

function draftOf({ view, says, judged, found, results, note }: Condition, end: End): Draft {
  const [first = '', last = ''] = [judged[0], judged.at(-1)];
  const range =
    first === last ? formatPeriod(first) : `${formatPeriod(first)} to ${formatPeriod(last)}`;
  const picked = end === 'first' ? found[0] : end === 'last' ? found.at(-1) : undefined;
  const months = found.map(({ month }) => month);
  const count = `${found.length || 'None'} of the ${judged.length} months with a figure, ${range}`;
  const title = !found.length
    ? headline(`no month in which ${says('')}`, range)
    : picked
      ? `${headline(says(`${end} `), '')} in ${formatPeriod(picked.month)}: ${picked.text}`
      : found.length > longest
        ? headline(`${says('')} in ${found.length} of ${judged.length} months`, range)
        : `${headline(says(''), '')} in ${formatPeriods(months)}`;
  const lines = found.slice(end === 'first' ? 0 : -longest, end === 'first' ? longest : undefined);
  return {
    kind: 'answer',
    title,
    reading: `${headline(says(''), range)}.`,
    query: {
      intent: 'series',
      operation: 'compare',
      measures: results.flatMap(({ measures }) => measures),
      periods: picked ? [picked.month] : months,
      entities: [],
    },
    blocks: [
      ...(picked?.blocks ?? []),
      calcOf(
        'Months',
        `${count}${found.length && found.length <= longest ? `: ${formatPeriods(months)}` : ''}.${note ? ` ${note}` : ''}`,
        { ...(results[0] as Calculation), value: found.length, unit: 'months', digits: 0, months },
      ),
      ...(end === 'first'
        ? [
            prose(
              'Before that',
              `The figures on this site start in ${formatPeriod(view.first ?? first)}. What happened earlier is not on record here.`,
            ),
          ]
        : []),
      ...(lines.length > 1
        ? [
            {
              type: 'list' as const,
              label:
                found.length > lines.length
                  ? `The ${end === 'first' ? 'first' : 'last'} ${longest}`
                  : 'Each of them',
              items: lines.map(({ month, text }) => ({ text: `${formatPeriod(month)}: ${text}.` })),
            },
          ]
        : []),
      covers(view.measure),
    ],
    results: results.map((it) => ({
      ...it,
      value: found.length,
      months: picked ? [picked.month] : months,
    })),
  };
}
