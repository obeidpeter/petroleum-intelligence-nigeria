// What percentage one figure is of another: a share that the site has as a measure, over several
// months, or one that the question puts together from two figures.
import { formatPeriods } from '../../../shared/periods.ts';
import { shareOf } from '../../../shared/measures.ts';
import type {
  Block,
  Calculation,
  Context,
  Draft,
  Entry,
  Operation,
  SeriesView,
  Span,
  TaggedQuestion,
} from '../../contract.ts';
import {
  collect,
  compare,
  isPartOf,
  max,
  min,
  monthsAskedFor,
  point,
  share,
  sumVolume,
  viewOf,
} from '../../engine/index.ts';
import { calcOf, statOf, viewsTable } from '../../respond/blocks.ts';
import { changeText, headline, nameInText, resultText, upperFirst } from '../../respond/words.ts';
import { askedIn, phrasesIn } from '../asked.ts';
import {
  alike,
  cautionBlocks,
  isAlike,
  latestOfAll,
  nameOf,
  publisherOf,
  titleTime,
  unitsOf,
  type Part,
} from '../figures.ts';

export interface ShareRequest {
  /** What is divided, and what it is divided by. */
  part: Part;
  whole: Part;
  /** The share, when the site has it as a measure of its own: "domestic-share". */
  own?: SeriesView;
  operation: 'share' | 'list' | 'max' | 'min' | 'difference';
  uses: Span[];
  words: number[];
}

const workedBy = ['max', 'min', 'difference', 'list', 'share', 'mean'] as const;

export function readShare(question: TaggedQuestion, context: Context): ShareRequest | undefined {
  const asked = askedIn(question);
  if (!asked || asked.negations.length || asked.units.length) return undefined;
  const { measures, periods, operations } = asked;
  if (!operations.every(({ value }) => workedBy.some((name) => name === value.name)))
    return undefined;
  const views = measures.map(({ value: { ids } }) =>
    ids.length === 1 ? context.measures.get(ids[0] as string) : undefined,
  );
  const [first, second] = views;
  if (!first || views.length > 2 || (views.length === 2 && !second)) return undefined;

  const names = operations.map(({ value }) => value.name);
  const wanted = workedBy.find((name) => names.includes(name));
  const { formula, partOf, id } = first.measure;
  const find = (name: string | undefined) => context.measures.get(name ?? '');
  const cue = operations.find(({ value }) => value.name === 'share');
  let pair: [part: SeriesView | undefined, whole: SeriesView | undefined];
  let own: SeriesView | undefined;
  const words = phrasesIn(question, ['came from', 'come from', 'comes from']);
  if (formula?.kind === 'share') {
    // One month of a share is a figure like any other, and its highest month too.
    if (second || (wanted && !/share|list|mean/.test(wanted))) return undefined;
    pair = [find(formula.part), find(formula.whole)];
    own = first;
  } else if (!cue) return undefined;
  else if (!second) {
    // "Crude oil production as a percentage" does not say of what.
    const [span] = measures as [Span<'measure'>];
    if (question.tokens[cue.end]?.text !== 'of') return undefined;
    // "What share of gas supply goes to power plants" says the rest of the name of the part. "What
    // percentage of rigs were active" names only the part, and the whole is all that it is a part
    // of: gas, and not the gas that is utilised.
    const named = restOfName(question, first, span, context);
    let whole = find(partOf);
    while (whole && find(whole.measure.partOf)) whole = find(whole.measure.partOf);
    pair = named ? [named.part, first] : [first, whole];
    words.push(...(named?.words ?? []));
  } else {
    // "A as a share of B", and "what share of B is A".
    const isAfter = (measures[0]?.start ?? 0) > cue.start;
    const isBackwards =
      isPartOf(second.measure.id, id, context) ||
      (isAfter && !isPartOf(id, second.measure.id, context));
    pair = isBackwards ? [second, first] : [first, second];
  }
  const [part, whole] = pair;
  if (!part || !whole) return undefined;
  const months = monthsOf(part, whole, periods);
  if (own && months.length < 2) return undefined;
  const partOfQuestion = (view: SeriesView): Part => ({
    id: view.measure.id,
    view,
    periods,
    months,
  });
  return {
    part: partOfQuestion(part),
    whole: partOfQuestion(whole),
    ...(own ? { own } : {}),
    operation: !wanted || wanted === 'mean' ? 'share' : wanted,
    uses: [...measures, ...periods, ...operations],
    words,
  };
}

/** "Gas supply goes to power plants": the words for "gas to power plants" that are not used yet. */
function restOfName(
  { tokens }: TaggedQuestion,
  { measure }: SeriesView,
  { end }: Span<'measure'>,
  { lexicon, measures }: Context,
): { part: SeriesView; words: number[] } | undefined {
  const [verb, link, ...rest] = tokens.slice(end);
  if (!/^(go|goes|went|is|are|was|were)$/.test(verb?.text ?? '') || link?.text !== 'to')
    return undefined;
  const product = measure.shortName.split(' ')[0]?.toLowerCase();
  for (const { id, words } of lexicon.entries('measure').toSorted(byLength)) {
    const [first, to, ...own] = words;
    const part = measures.get(id);
    if (!part || first !== product || to !== 'to' || !own.length) continue;
    if (own.every((word, at) => rest[at]?.text === word))
      return {
        part,
        words: [verb, link, ...rest.slice(0, own.length)].flatMap((it) => it?.index ?? []),
      };
  }
  return undefined;
}

const byLength = (a: Entry, b: Entry) => b.words.length - a.words.length;

/** Without a time, and for "latest", it is the latest month that has both figures. */
function monthsOf(
  part: SeriesView,
  whole: SeriesView,
  periods: readonly Span<'period'>[],
): string[] {
  const both = latestOfAll([part, whole]);
  const months = periods.flatMap(({ value }) =>
    value.form === 'latest' && both ? [both] : monthsAskedFor(value, whole),
  );
  return [...new Set(periods.length ? months : both ? [both] : [])].sort();
}

export function answerShare(request: ShareRequest, context: Context): Draft | null {
  const { own, operation } = request;
  const [part, whole] = alike([request.part, request.whole]) as [Part, Part];
  const { months } = request.part;
  const time = titleTime([request.part]) ?? '';
  const subject = own ? nameInText(own.measure) : `${nameOf(part)} as a share of ${nameOf(whole)}`;
  const name = upperFirst(subject);
  /** Every figure behind the shares. The sources and the coverage come from them. */
  const behind = [request.part, request.whole].map(({ view }): Calculation => ({
    ...collect(view, months),
    value: null,
  }));
  const draft = (
    kind: 'answer' | 'not_covered',
    title: string,
    reading: string,
    asked: Operation,
    blocks: Block[],
    results: readonly Calculation[],
  ): Draft => ({
    kind,
    title,
    reading: `${reading}.`,
    query: {
      intent: 'series',
      operation: asked,
      measures: own ? [own.measure.id] : [part.id, whole.id],
      periods: [
        ...results.flatMap((result) => result.used),
        ...part.periods.flatMap(({ value }) => (value.form === 'month' ? [value.month] : [])),
      ],
      entities: [],
    },
    blocks,
    results,
  });

  const reason = whyNoShare(part, whole, context);
  if (reason)
    return draft(
      'not_covered',
      headline(`No percentage for ${subject}`, time),
      headline(subject, time),
      'share',
      [
        { type: 'text', label: 'Why', text: reason },
        ...[request.part, request.whole].flatMap(({ view }) =>
          months.length > 1
            ? []
            : point(view, months[0] ?? '').points.map((item) => statOf(view.measure, item)),
        ),
      ],
      behind,
    );

  const monthly =
    own ?? viewOf(shareOf(part.view.measure, whole.view.measure, { name, shortName: 'Share' }));
  const results = own ? [{ ...collect(own, months), value: null }] : behind;
  const total = share(part.view, whole.view, months);
  if (total.value === null) {
    const last = monthly.latest;
    return draft(
      'not_covered',
      headline(`No figure for ${subject}`, time),
      headline(subject, time),
      'share',
      [
        {
          type: 'text',
          label: 'Latest published month',
          text: last
            ? `${formatPeriods([last])}: ${resultText(point(monthly, last))}.`
            : 'No month has both figures.',
        },
      ],
      results,
    );
  }

  const isPart = isPartOf(part.id, whole.id, context);
  const table: Block[] =
    months.length > 1 && months.length <= 24
      ? [viewsTable('By month', [part.view, whole.view, monthly], months)]
      : [];
  const notes: Block[] = [
    ...(isPart
      ? []
      : [
          {
            type: 'text' as const,
            label: 'Not a part of it',
            text: `${upperFirst(nameOf(part))} is not a part of ${nameOf(whole)}. The percentage only says how large one is next to the other.`,
          },
        ]),
    ...cautionBlocks([part, whole], context).filter(() => !isPart),
  ];

  if (operation === 'max' || operation === 'min') {
    const placed = { ...(operation === 'max' ? max : min)(monthly, months), measures: [] };
    const word = operation === 'max' ? 'Highest' : 'Lowest';
    return draft(
      'answer',
      `${headline(`${word} ${subject}`, time)}: ${resultText(placed)} (${formatPeriods(placed.months)})`,
      headline(`${word} month of ${subject}`, time),
      operation,
      [
        ...placed.points
          .filter(({ month }) => placed.months.includes(month))
          .map((item) => statOf(monthly.measure, item)),
        ...table,
        ...notes,
      ],
      [placed, ...results],
    );
  }

  if (operation === 'difference') {
    const of = (month = ''): Calculation => ({ ...point(monthly, month), measures: [] });
    const [from, to] = [of(months[0]), of(months.at(-1))];
    const change = compare(from, to);
    if (change.value === null || months.length < 2) return null;
    const [a, b] = [from, to].map((result) => formatPeriods(result.asked));
    return draft(
      'answer',
      `${name}: ${changeText(change)} from ${a} to ${b}`,
      headline(`Change in ${subject}`, `${a} to ${b}`),
      'difference',
      [
        calcOf(
          'Change',
          `${resultText(from)} in ${a}, ${resultText(to)} in ${b}: ${changeText(change)}.`,
          change,
        ),
        ...table,
        ...notes,
      ],
      [from, to, ...results],
    );
  }

  const isSeveral = total.used.length > 1;
  /** "Gas exports (92,410.74 MMSCF)", or "gas exports (942,743.24 MMSCF in total)". */
  const say = (one: Part) =>
    `${nameOf(one)} (${
      isSeveral
        ? `${resultText(sumVolume(one.view, total.used))} in total`
        : resultText(point(one.view, total.used[0] ?? ''))
    })`;
  const working = calcOf(
    'How it is worked out',
    `This site divides ${say(part)} by ${say(whole)}: ${resultText(total)}.`,
    total,
  );
  return draft(
    'answer',
    `${headline(subject, time)}: ${resultText(total)}`,
    `${headline(subject, time)}${isSeveral ? ', the total of one divided by the total of the other' : ''}`,
    'share',
    [working, ...table, ...notes],
    [{ ...total, measures: own ? [] : total.measures }, ...results],
  );
}

/** Different units, or two publishers who do not count in the same way. */
function whyNoShare(part: Part, whole: Part, context: Context): string | undefined {
  if (!isAlike([part, whole]))
    return `${unitsOf([part, whole])}, so one is no percentage of the other.`;
  const [first, second] = [part, whole].map(({ view }) => publisherOf(view, context));
  if (first === second) return undefined;
  return `${upperFirst(nameOf(part))} comes from ${first} and ${nameOf(whole)} from ${second}. They may count in different ways, so a percentage could mislead. ${upperFirst(nameOf(part))}: ${part.view.measure.description}`;
}
