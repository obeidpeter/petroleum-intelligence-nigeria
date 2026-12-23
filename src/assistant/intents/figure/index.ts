// One published figure: the latest, or that of one month. It is also the example for the other
// intents; docs/assistant.md goes through it.
import type {
  Calculation,
  Context,
  Draft,
  IntentModule,
  Option,
  ParsedQuery,
  Score,
  SeriesView,
  Span,
  TaggedQuestion,
} from '../../contract.ts';
import { latest, point, sumVolume } from '../../engine/index.ts';
import { isActivity, namesQuantity } from '../../lexicon/roots.ts';
import { figureWords, politeWords, statusWords } from '../../lexicon/words.ts';
import { calcOf, inDisplayUnit, statOf, workingOf } from '../../respond/blocks.ts';
import { headline, listOf, nameInText, questionFor, resultText } from '../../respond/words.ts';
import { formatPeriod } from '../../../shared/periods.ts';
import { spansOf } from '../../taggers/span.ts';
import { confidence } from '../confidence.ts';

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

  score(question, context): Score | null {
    const request = read(question);
    if (!request) return null;
    const { measure, period, uses } = request;
    const view = settledView(measure, context);
    if (view && !period && isDefinition(question)) return null;
    return {
      score: !view ? confidence.weak : period ? confidence.certain : confidence.likely,
      reason: view
        ? `one measure and ${period ? 'one month' : 'no period, so the latest month'}`
        : 'a month or an unclear measure, so it can only ask back',
      uses: [...uses, ...(view ? countWords(question, uses, view) : [])],
      words: [
        ...statusWordsIn(question, request, view),
        ...(view && measure ? unitWords(question, measure, view) : []),
      ],
    };
  },

  run(question, context): Draft | null {
    const request = read(question);
    if (!request) return null;
    const view = settledView(request.measure, context);
    return view ? answer(view, request, context) : askWhichMeasure(request, context);
  },
};
export default figureIntent;

/** Undefined when the question needs more than one figure, or another intent. */
function read(question: TaggedQuestion): Request | undefined {
  const polarity = spansOf(question, 'polarity');
  const excluded = new Set(polarity.flatMap((span) => span.value.negates));
  const isAsked = (span: Span) => !span.tokens.some((token) => excluded.has(token));

  const periods = spansOf(question, 'period');
  const [period, ...morePeriods] = periods.filter(isAsked);
  const [measure, ...moreMeasures] = spansOf(question, 'measure');
  if (moreMeasures.length || morePeriods.length || (!measure && !period)) return undefined;
  // "Everything but gas" asks for the others.
  if (measure && !isAsked(measure)) return undefined;
  if (period && !['latest', 'month'].includes(period.value.form)) return undefined;
  // "Not in November" is understood only next to the month that is meant instead.
  const others = periods.filter((span) => span !== period);
  if (others.length && !period) return undefined;
  // "June, excluding June" contradicts itself, and "the latest, not November" may be October.
  const asked = period?.value.form === 'month' ? period.value.month : undefined;
  if (others.some(({ value }) => !asked || (value.form === 'month' && value.month === asked)))
    return undefined;
  const negations = polarity.filter((span) =>
    others.some((other) => other.tokens.some((token) => span.value.negates.includes(token))),
  );
  const total =
    measure && period?.value.form === 'month'
      ? spansOf(question, 'operation').find(
          (span) => span.value.name === 'sum' && span.end === measure.start,
        )
      : undefined;
  return {
    ...(measure ? { measure } : {}),
    ...(period ? { period } : {}),
    ...(total ? { total } : {}),
    uses: [measure ?? [], periods, negations, total ?? []].flat(),
  };
}

/** The measure, when the words name exactly one and it has figures. */
function settledView(
  span: Span<'measure'> | undefined,
  { measures }: Context,
): SeriesView | undefined {
  const [id, ...others] = span?.value.ids ?? [];
  return id && !others.length && !span?.value.partial ? measures.get(id) : undefined;
}

/** "What is condensate?" names a product, and nothing says that a figure is wanted. */
const isDefinition = ({ tokens }: TaggedQuestion): boolean =>
  !tokens.some(({ text }) => namesQuantity(text) || /^(how|day)$/.test(text)) &&
  tokens.some(
    ({ index, text }) => text === 'what' && /^(is|are)$/.test(tokens[index + 1]?.text ?? ''),
  );

/** "How many" right before something that is counted: "how many active rigs". */
const countWords = (
  question: TaggedQuestion,
  uses: readonly Span[],
  { measure }: SeriesView,
): Span[] =>
  ['count', 'days'].includes(measure.quantity)
    ? spansOf(question, 'question').filter(
        (span) =>
          span.value.word === 'how-many' &&
          uses.some((used) => used.type === 'measure' && used.start === span.end),
      )
    : [];

/** Words that say what the figure is anyway: "per day" and "rate" for a daily rate. */
function unitWords(
  { tokens }: TaggedQuestion,
  measure: Span<'measure'>,
  { measure: { quantity } }: SeriesView,
): number[] {
  const word = (index: number) => tokens[index]?.text ?? '';
  // "The crude oil rate" may be a price. "The rate of crude oil production" is not.
  const isRate = measure.tokens.some((index) => isActivity(word(index)));
  return tokens.flatMap(({ index, text }) => {
    if (text === 'value') {
      // "The value of gas exports" would be money. "What value" and "the latest value" are not.
      const isAmount = quantity === 'rate' || quantity === 'volume';
      const isFigure = /^(what|latest|exact)$/.test(word(index - 1)) && word(index + 1) !== 'of';
      return !isAmount || isFigure ? [index] : [];
    }
    if (quantity !== 'rate') return [];
    if (text === 'daily') return [index];
    if (text === 'rate') return isRate || word(index - 1) === 'daily' ? [index] : [];
    return text === 'day' && /^(per|a|each|every)$/.test(word(index - 1)) ? [index - 1, index] : [];
  });
}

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
    return tokens
      .filter(({ text }) => statusWords.has(text) || /^(still|yet|already)$/.test(text))
      .map(({ index }) => index);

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

function answer(view: SeriesView, { period, total }: Request, context: Context): Draft {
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
  const result = month ? point(view, month) : latest(view);
  const [found] = result.points;
  if (!month || !found) return unpublished(view, month, query, result);

  const subject = headline(measure.name, formatPeriod(month));
  const volume = total && measure.quantity === 'rate' ? sumVolume(view, [month]) : undefined;
  return {
    kind: 'answer',
    title: `${subject}: ${resultText(result)}`,
    reading: `${subject}${asked ? '' : ', the latest published month'}.`,
    query,
    blocks: [
      statOf(measure, found),
      ...inDisplayUnit(measure, found),
      ...(volume
        ? [calcOf('In the whole month', `Over the month this is ${resultText(volume)}.`, volume)]
        : []),
      ...workingOf(measure, month, context),
      { type: 'text', label: 'What it covers', text: measure.description },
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
): Draft {
  const { measure } = view;
  return {
    kind: 'not_covered',
    title: `${measure.name}: no figure${month ? ` for ${formatPeriod(month)}` : ''}`,
    reading: `${headline(measure.name, month ? formatPeriod(month) : '')}.`,
    query,
    blocks: [
      view.latest
        ? {
            type: 'text',
            label: 'Latest published month',
            text: `${formatPeriod(view.latest)}: ${resultText(latest(view))}.`,
          }
        : { type: 'text', label: 'Why', text: 'No month of this measure is published yet.' },
    ],
    results: [result],
  };
}

/** "Production in November": oil or gas? */
function askWhichMeasure({ measure, period }: Request, { measures }: Context): Draft {
  const all = [...measures.values()].map((view) => view.measure);
  const headlines = all.filter((item) => item.display?.kpi);
  const offered = measure
    ? measure.value.ids.flatMap((id) => measures.get(id)?.measure ?? [])
    : headlines.length > 1
      ? headlines
      : all;
  const month = period?.value.form === 'month' ? period.value.month : undefined;
  const options = offered
    .slice(0, 5)
    .map((item): Option => ({ label: item.name, question: questionFor(item, month) }));
  const query: ParsedQuery = {
    intent: 'series',
    operation: 'none',
    measures: [],
    periods: [],
    entities: [],
  };
  const names = listOf(offered.slice(0, 5).map(nameInText), 'or');
  // The words are part of one name only. That is a guess, and a question back needs a choice.
  const [only, ...others] = options;
  if (measure && only && !others.length)
    return {
      kind: 'not_covered',
      title: 'No figure with that name',
      reading: `"${measure.surface}" is not the name of a figure on this site.`,
      query,
      blocks: [
        { type: 'text', label: 'The closest figure', text: `${only.label}. Ask: ${only.question}` },
      ],
      links: [{ label: `See ${names} by month`, to: `explore/${measure.value.ids[0]}` }],
    };
  return {
    kind: 'clarify',
    title: 'Which figure do you mean?',
    reading: measure
      ? `"${measure.surface}" could be ${names}.`
      : `A figure${month ? ` for ${formatPeriod(month)}` : ''}, but the question does not say of what.`,
    query,
    options,
  };
}
