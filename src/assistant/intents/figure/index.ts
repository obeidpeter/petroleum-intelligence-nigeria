// One published figure: the latest, or that of one month. It is also the example for the other
// intents; docs/assistant.md goes through it.
import type {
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
import { describeAbsence, latest, point, sumVolume } from '../../engine/index.ts';
import { figureWords, statusWords } from '../../lexicon/words.ts';
import { calcOf, inDisplayUnit, statOf, workingOf } from '../../respond/blocks.ts';
import { headline, listOf, lowerFirst, questionFor, resultText } from '../../respond/words.ts';
import { formatPeriod } from '../../../shared/periods.ts';
import { spansOf } from '../../taggers/span.ts';
import { confidence } from '../confidence.ts';

/** The parts of a question that this intent understands. */
interface Request {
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
    const settled = settledView(measure, context);
    if (settled && measure && !period && isDefinition(question, measure, context)) return null;
    return {
      score: !settled ? confidence.weak : period ? confidence.certain : confidence.likely,
      reason: settled
        ? `one measure and ${period ? 'one month' : 'no period, so the latest month'}`
        : 'a month or an unclear measure, so it can only ask back',
      uses,
      words: extraWords(question, settled),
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
  if (period && !['latest', 'month'].includes(period.value.form)) return undefined;
  // "Not in November" is understood only next to the month that is meant instead.
  const others = periods.filter((span) => span !== period);
  if (others.length && !period) return undefined;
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

/** "What is condensate?" has the name of a glossary term and no sign that a figure is wanted. */
function isDefinition(
  { original, tokens }: TaggedQuestion,
  { start, end }: Span<'measure'>,
  { lexicon }: Context,
): boolean {
  const wantsFigure = tokens.some(({ text }) => figureWords.has(text) || /^(how|day)$/.test(text));
  return (
    !wantsFigure &&
    lexicon
      .find({ original, tokens }, ['term'])
      .some((match) => match.start <= start && match.end >= end)
  );
}

/** Words that say what the figure is anyway: its status, "per day" and "rate" for a daily rate. */
function extraWords({ tokens }: TaggedQuestion, view: SeriesView | undefined): number[] {
  const quantity = view?.measure.quantity;
  return tokens.flatMap(({ index, text }) => {
    if (statusWords.has(text)) return [index];
    // The value of a volume would be money.
    if (text === 'value') return quantity && quantity !== 'volume' ? [index] : [];
    if (quantity !== 'rate') return [];
    if (text === 'daily' || text === 'rate') return [index];
    const before = tokens[index - 1]?.text ?? '';
    return text === 'day' && /^(per|a|each|every)$/.test(before) ? [index - 1, index] : [];
  });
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
  if (!month || !found) return unpublished(view, month, query, context);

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
      ...(found.note ? [{ type: 'text' as const, label: 'Note', text: found.note }] : []),
      ...(found.revisionNote
        ? [{ type: 'text' as const, label: 'Revision', text: found.revisionNote }]
        : []),
    ],
    results: [result, ...(volume ? [volume] : [])],
  };
}

/** The month has no figure. The latest one is offered under its own name, never in its place. */
function unpublished(
  view: SeriesView,
  month: string | undefined,
  query: ParsedQuery,
  { now }: Context,
): Draft {
  const { measure } = view;
  const newest = latest(view);
  return {
    kind: 'not_covered',
    title: `${measure.name}: no figure${month ? ` for ${formatPeriod(month)}` : ''}`,
    reading: `${headline(measure.name, month ? formatPeriod(month) : '')}.`,
    query,
    blocks: [
      {
        type: 'text',
        label: 'Why',
        text: month
          ? describeAbsence([month], view, now).join(' ')
          : 'No month of this measure is published yet.',
      },
      ...(view.latest
        ? [
            {
              type: 'text' as const,
              label: 'Latest published month',
              text: `${formatPeriod(view.latest)}: ${resultText(newest)}.`,
            },
          ]
        : []),
    ],
    cites: measure.sources,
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
  const names = listOf(
    options.map((option) => lowerFirst(option.label)),
    'or',
  );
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
