// One published figure: the latest, or that of one month. It is also the example for the other
// intents; docs/assistant.md goes through it.
import type {
  Block,
  Calculation,
  Context,
  Draft,
  IntentModule,
  ParsedQuery,
  Point,
  Score,
  SeriesView,
  Span,
  TaggedQuestion,
} from '../../contract.ts';
import { newest, point, sumVolume } from '../../engine/index.ts';
import { namesQuantity } from '../../lexicon/roots.ts';
import { figureWords, politeWords, statusWords } from '../../lexicon/words.ts';
import {
  covers,
  calcOf,
  inDisplayUnit,
  latestMonth,
  statOf,
  prose,
  workingOf,
} from '../../respond/blocks.ts';
import { linkToRecord } from '../../respond/links.ts';
import { headline, questionFor, textOf } from '../../respond/words.ts';
import { formatNumber } from '../../../shared/format.ts';
import { formatPeriod } from '../../../shared/periods.ts';
import { spansOf, indexesOf, hasWord } from '../../taggers/span.ts';
import { asksYesNo, countWords, refuted, settledView, unitWords } from '../claims.ts';
import { certain, likely, weak } from '../confidence.ts';
import { askQuery, askWhichOf, offeredFor } from '../which.ts';

/** The parts of a question that this intent understands. */
interface Request {
  /** Absent for "and in June?". The reply then asks back. */
  measure?: Span<'measure'>;
  period?: Span<'period'>;
  /** "Total" next to one month. For a daily rate the answer then adds the volume of the month. */
  total?: Span<'operation'>;
  uses: Span[];
}

const figureIntent: IntentModule = {
  priority: 50,
  words: [...statusWords],

  score(q, ctx): Score | null {
    const request = read(q);
    if (!request) return null;
    const { measure, period, uses } = request;
    const view = settledView(measure, ctx);
    if (view && !period && isDefinition(q)) return null;
    return {
      score: !view ? weak : period ? certain : likely,
      reason: view
        ? `one measure and ${period ? 'one month' : 'no period, so the latest month'}`
        : 'a month or an unclear measure, so it can only ask back',
      uses: [...uses, ...(view ? countWords(q, uses, view) : [])],
      words: [
        ...statusWordsIn(q, request, view),
        ...(view && measure ? unitWords(q, measure, view) : []),
      ],
    };
  },

  run(q, ctx): Draft | null {
    const request = read(q);
    if (!request) return null;
    const view = settledView(request.measure, ctx);
    if (!view) return askWhichMeasure(request, ctx);
    const draft = answer(view, request, ctx, asksYesNo(q) ? statusNamed(q) : undefined);
    // "The volume of petrol in stock"
    const isVolume = hasWord(q.tokens, /^volumes?$/);
    return isVolume && view.measure.unit === 'days'
      ? { ...draft, title: `No volume is published. ${draft.title}` }
      : draft;
  },
};
export default figureIntent;

const statusNamed = ({ tokens }: TaggedQuestion) =>
  tokens.find(({ text }) => statusWords.has(text))?.text;

/** Undefined when the question needs more than one figure, or another intent. */
function read(q: TaggedQuestion): Request | undefined {
  const { isAsked, negating } = refuted(q);
  const periods = spansOf(q, 'period');
  const [period, ...morePeriods] = periods.filter(isAsked);
  const [measure, ...moreMeasures] = spansOf(q, 'measure');
  if (moreMeasures.length || morePeriods.length || (!measure && !period)) return undefined;
  // "Everything but gas" asks for the others.
  if (measure && !isAsked(measure)) return undefined;
  if (period && !['latest', 'month'].includes(period.value.form)) return undefined;
  // "Not in November" is understood only next to another month that is meant instead. "The latest,
  // not November" may be October. "Without yesterday" is no month at all.
  const others = periods.filter((span) => span !== period);
  const asked = period?.value.form === 'month' && period.value.month;
  const isRuledOut = ({ value }: Span<'period'>) =>
    asked && value.form !== 'unread' && !(value.form === 'month' && value.month === asked);
  if (!others.every(isRuledOut)) return undefined;
  const total =
    measure && asked
      ? spansOf(q, 'operation').find(
          (span) => span.value.name === 'sum' && span.end === measure.start,
        )
      : undefined;
  // "How much is a barrel of oil" asks for the price, and the price is what is shown.
  const priceAsked =
    measure?.value.ids.join() === 'price-crude'
      ? spansOf(q, 'question').filter(({ value }) => value.word === 'how-much-is')
      : [];
  return {
    ...(measure ? { measure } : {}),
    ...(period ? { period } : {}),
    ...(total ? { total } : {}),
    uses: [measure ?? [], periods, negating(others), total ?? [], priceAsked].flat(),
  };
}

/**
 * "What is condensate?" names a product, and "what is flaring?" something that happens to it.
 * Nothing says that a figure is wanted.
 */
const isDefinition = ({ tokens }: TaggedQuestion): boolean =>
  !tokens.some(
    ({ text }) => (namesQuantity(text) && text !== 'flaring') || /^(how|day)$/.test(text),
  ) &&
  tokens.some(
    ({ index, text }) => text === 'what' && /^(is|are)$/.test(tokens[index + 1]?.text ?? ''),
  );

/**
 * Words about how final the figure is, where the reply answers to them. "Is the figure for June
 * final?" is answered by the status that every reply shows. "The revised figure for June" is
 * understood only when it has been revised, and "which figures are revised" asks for a list.
 */
function statusWordsIn(
  { tokens }: TaggedQuestion,
  { measure, period }: Request,
  view: SeriesView | undefined,
): number[] {
  const first = tokens.find(({ text }) => !politeWords.has(text));
  if (/^(is|are|was|were)$/.test(first?.text ?? ''))
    return indexesOf(
      tokens.filter(({ text }) => statusWords.has(text) || /^(still|yet|already)$/.test(text)),
    );

  const month = period?.value.form === 'month' ? period.value.month : view?.latest;
  const shown = view?.points.get(month ?? '')?.status;
  const isTrue = (text: string): boolean => {
    if (/^un/.test(text)) return false;
    if (/^(provisional|preliminary)$/.test(text)) return shown === 'provisional';
    if (text === 'revised') return shown === 'revised';
    return !/^(final|confirmed)$/.test(text) || shown !== 'provisional';
  };
  const found = new Set<number>();
  // From the end, because one may stand before another: "official published figure".
  for (const { index, text } of tokens.toReversed()) {
    const next = tokens[index + 1];
    const describesFigure =
      next !== undefined &&
      (measure?.tokens.includes(next.index) || figureWords.has(next.text) || found.has(next.index));
    if (statusWords.has(text) && describesFigure && isTrue(text)) found.add(index);
  }
  return [...found];
}

/** "Is the figure for June final?" The site only knows what the source says about it. */
function verdictOn(word: string, status: Point['status']): string {
  const isOpen = status === 'provisional';
  if (/^(final|confirmed)$/.test(word))
    return isOpen ? 'no, it is provisional. ' : 'it is not marked as provisional. ';
  if (/^(provisional|preliminary|unconfirmed)$/.test(word))
    return isOpen ? 'yes, it is provisional. ' : 'no, it is not marked as provisional. ';
  return '';
}

function answer(
  view: SeriesView,
  { period, total }: Request,
  ctx: Context,
  statusAsked?: string,
): Draft {
  const { measure } = view;
  const asked = period?.value.form === 'month' ? period.value.month : undefined;
  const month = asked ?? view.latest;
  const query: ParsedQuery = {
    intent: 'series',
    operation: asked ? 'point' : 'latest',
    measures: [measure.id],
    periods: month ? [month] : [],
    entities: [],
  };
  const result = month ? point(view, month) : newest(view);
  const [found] = result.points;
  if (!month || !found) return unpublished(view, month, query, result, ctx);

  const subject = headline(measure.name, formatPeriod(month));
  const volume = total && measure.quantity === 'rate' ? sumVolume(view, [month]) : undefined;
  // Few readers know what 1,717 kb/d is.
  const { value, status } = found;
  const inWords =
    measure.unit === 'kb/d' ? `, or ${formatNumber(value / 1000, 2)} million barrels a day` : '';
  const inTotal = volume ? `, ${textOf(volume)} in total` : '';
  return {
    kind: 'answer',
    title: `${subject}: ${statusAsked ? verdictOn(statusAsked, status) : ''}${textOf(result)}${inTotal || inWords}`,
    reading: `${subject}${asked ? '' : ', the latest published month'}.`,
    query,
    blocks: [
      statOf(measure, found),
      ...inDisplayUnit(measure, found),
      ...(volume
        ? [calcOf('In the whole month', `Over the month this is ${textOf(volume)}.`, volume)]
        : []),
      ...workingOf(measure, month, ctx),
      covers(measure),
    ],
    results: [result, ...(volume ? [volume] : [])],
  };
}

/**
 * The month has no figure. The coverage line says why, because the empty result is part of the
 * draft. The latest figure is offered under its own name, never in the place of the other one.
 */
function unpublished(
  view: SeriesView,
  month: string | undefined,
  query: ParsedQuery,
  result: Calculation,
  ctx: Context,
): Draft {
  const { measure } = view;
  return {
    kind: 'not_covered',
    title: `${measure.name}: no figure${month ? ` for ${formatPeriod(month)}` : ''}`,
    reading: `${headline(measure.name, month ? formatPeriod(month) : '')}.`,
    query,
    blocks: [latestMonth(view), ...alsoFrom(view, month, ctx)],
    results: [result],
  };
}

/**
 * A series that starts later than that of another publisher. The other figure is not given, because
 * it was not asked for, and the reply says how to ask.
 */
const alsoFrom = ({ measure }: SeriesView, month = '', { measures }: Context): Block[] =>
  [...measures.values()]
    .filter(
      ({ points, measure: { id, group, quantity, secondary } }) =>
        secondary &&
        // The Central Bank counts crude oil without condensate.
        measure.id !== 'condensate' &&
        id !== measure.id &&
        group === measure.group &&
        quantity === measure.quantity &&
        points.has(month),
    )
    .map((other) =>
      prose(
        'From another publisher',
        `The site has a figure for this month under “${other.measure.name}”. Ask: ${questionFor(other.measure, month)}`,
      ),
    );

/** "Production in November": oil or gas? */
function askWhichMeasure({ measure, period }: Request, ctx: Context): Draft {
  const offered = offeredFor(
    measure,
    [...ctx.measures.values()].map((view) => view.measure),
  );
  const month = period?.value.form === 'month' ? period.value.month : undefined;
  // The words are part of one name only. That is a guess, and a question back needs a choice.
  const [only, ...others] = offered;
  if (measure && only && !others.length)
    return {
      kind: 'not_covered',
      title: 'No figure with that name',
      reading: `"${measure.surface}" is not the name of a figure on this site.`,
      query: askQuery,
      blocks: [prose('The closest figure', `${only.name}. Ask: ${questionFor(only, month)}`)],
      links: [linkToRecord('measure', only.id, ctx) ?? []].flat(),
    };
  return askWhichOf(
    measure,
    offered,
    (item) => questionFor(item, month),
    `A figure${month ? ` for ${formatPeriod(month)}` : ''}, but the question does not say of what.`,
  );
}
