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
  OperationValue,
  SeriesView,
  Span,
  TaggedQuestion,
} from '../../contract.ts';
import {
  collect,
  compare,
  isPartOf,
  max,
  mean,
  min,
  monthsAskedFor,
  point,
  shareIn,
  sumVolume,
  viewOf,
} from '../../engine/index.ts';
import { calcOf, latestValue, statOf, viewsTable, prose } from '../../respond/blocks.ts';
import { limitText } from '../../respond/questions.ts';
import { changeText, headline, nameInText, textOf, capital } from '../../respond/words.ts';
import { askedIn, linksBefore, phrasesIn } from '../asked.ts';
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
import { unique } from '../../../shared/unique.ts';

export interface ShareRequest {
  /** What is divided, and what it is divided by. */
  part: Part;
  whole: Part;
  /** The share, when the site has it as a measure of its own: "domestic-share". */
  own?: SeriesView;
  operation: 'share' | 'list' | 'max' | 'min' | 'difference';
  /** "Were gas exports as a share of gross gas above 50%?" */
  limit?: OperationValue;
  uses: Span[];
  words: number[];
}

const workedBy = ['threshold', 'max', 'min', 'difference', 'list', 'share', 'mean'] as const;

export function readShare(q: TaggedQuestion, ctx: Context): ShareRequest | undefined {
  const asked = askedIn(q);
  if (!asked || asked.negations.length || asked.units.length) return undefined;
  const { measures, periods, operations } = asked;
  if (!operations.every(({ value }) => workedBy.some((name) => name === value.name)))
    return undefined;
  const views = measures.map(({ value: { ids } }) =>
    ids.length === 1 ? ctx.measures.get(ids[0] as string) : undefined,
  );
  const [first, second] = views;
  if (!first || views.length > 2 || (views.length === 2 && !second)) return undefined;

  const names = operations.map(({ value }) => value.name);
  const wanted = workedBy.find((name) => names.includes(name));
  const { formula, partOf, id } = first.measure;
  const find = (name: string | undefined) => ctx.measures.get(name ?? '');
  const cue = operations.find(({ value }) => value.name === 'share');
  const limit = operations.find(({ value }) => value.name === 'threshold')?.value;
  if (limit && (names.length !== 2 || !cue || percentOf(limit) === undefined)) return undefined;
  let pair: [part: SeriesView | undefined, whole: SeriesView | undefined];
  let own: SeriesView | undefined;
  const words = [
    ...phrasesIn(q, ['came from', 'come from', 'comes from']),
    // "As a share of total liquids"
    ...linksBefore(q, measures, ['total', 'all', 'overall']),
  ];
  if (formula?.kind === 'share') {
    // One month of a share is a figure like any other, and its highest month too.
    if (second || (wanted && !/share|list|mean/.test(wanted))) return undefined;
    pair = [find(formula.part), find(formula.whole)];
    own = first;
  } else if (!cue) return undefined;
  else if (!second) {
    // "Crude oil production as a percentage" does not say of what.
    const [span] = measures as [Span<'measure'>];
    if (q.tokens[cue.end]?.text !== 'of') return undefined;
    // "What share of gas supply goes to power plants" says the rest of the name of the part. "What
    // percentage of rigs were active" names only the part, and the whole is all that it is a part
    // of: gas, and not the gas that is utilised.
    const named = restOfName(q, first, span, ctx);
    let whole = find(partOf);
    while (whole && find(whole.measure.partOf)) whole = find(whole.measure.partOf);
    pair = named ? [named.part, first] : [first, whole];
    words.push(...(named?.words ?? []));
  } else {
    // "A as a share of B", and "what share of B is A".
    const isAfter = (measures[0]?.start ?? 0) > cue.start;
    const isBackwards =
      isPartOf(second.measure.id, id, ctx) || (isAfter && !isPartOf(id, second.measure.id, ctx));
    pair = isBackwards ? [second, first] : [first, second];
  }
  const [part, whole] = pair;
  if (!part || !whole || part === whole) return undefined;
  const months = monthsOf(part, whole, periods);
  // "What share of the gas of 2025 was flared in December" has a time for each of the two, and "as a
  // percentage of last year" names nothing that the year is of.
  const times = periods.map(({ value }) => monthsAskedFor(value, whole).length);
  // "Gas flared in June as a share of gas in July" has one as well.
  const isEach =
    times.length === 2 &&
    measures.some(({ tokens }) =>
      tokens.some((at) => periods[0]!.start < at && at < periods[1]!.start),
    );
  const isUneven = new Set(times).size > 1 || (isEach && months.length > 1);
  if (isUneven || (!second && cue && periods.some(({ start }) => isAt(q, cue.end, start))))
    return undefined;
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
    operation: !wanted || /^(mean|threshold)$/.test(wanted) ? 'share' : (wanted as 'max'),
    ...(limit ? { limit } : {}),
    uses: [...measures, ...periods, ...operations],
    words,
  };
}

/** The 50 of "above 50%". */
const percentOf = ({ limit }: OperationValue) =>
  typeof limit === 'object' && limit.unit === '%' ? limit.value : undefined;

/** "Of" and a time: "as a percentage of last year". */
const isAt = ({ tokens }: TaggedQuestion, of: number, start: number) =>
  tokens[of]?.text === 'of' && tokens.slice(of + 1, start).every(({ text }) => text === 'the');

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
  // "The last six months" are those that both have.
  const shared = part.months.filter((month) => whole.points.has(month));
  const months = periods.flatMap(({ value }) =>
    value.form === 'last'
      ? shared.slice(-value.count)
      : value.form === 'latest' && both
        ? [both]
        : monthsAskedFor(value, whole),
  );
  return unique(periods.length ? months : both ? [both] : []).sort();
}

export function answerShare(request: ShareRequest, ctx: Context): Draft | null {
  const { own, operation } = request;
  const [part, whole] = alike([request.part, request.whole]) as [Part, Part];
  const { months } = request.part;
  const time = titleTime([request.part]) ?? '';
  const subject = own ? nameInText(own.measure) : `${nameOf(part)} as a share of ${nameOf(whole)}`;
  const name = capital(subject);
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

  const reason = whyNoShare(part, whole, ctx);
  if (reason)
    return draft(
      'not_covered',
      headline(`No percentage for ${subject}`, time),
      headline(subject, time),
      'share',
      [
        prose('Why', reason),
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
  const total = shareIn(part.view, whole.view, months);
  if (total.value === null) {
    const last = monthly.latest;
    return draft(
      'not_covered',
      headline(`No figure for ${subject}`, time),
      headline(subject, time),
      'share',
      [
        prose(
          'Latest published month',
          last
            ? `${formatPeriods([last])}: ${latestValue(monthly)}.`
            : 'No month has both figures.',
        ),
      ],
      results,
    );
  }

  const isPart = isPartOf(part.id, whole.id, ctx);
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
            text: `${capital(nameOf(part))} is not a part of ${nameOf(whole)}. The percentage only says how large one is next to the other.`,
          },
        ]),
    ...cautionBlocks([part, whole], ctx).filter(() => !isPart),
  ];

  if (operation === 'max' || operation === 'min') {
    const placed = { ...(operation === 'max' ? max : min)(monthly, months), measures: [] };
    const word = operation === 'max' ? 'Highest' : 'Lowest';
    return draft(
      'answer',
      `${headline(`${word} ${subject}`, time)}: ${textOf(placed)} (${formatPeriods(placed.months)})`,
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
          `${textOf(from)} in ${a}, ${textOf(to)} in ${b}: ${changeText(change)}.`,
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
  const say = (one: Part) => {
    const sum = sumVolume(one.view, total.used);
    // Prices, counts and days of stock have an average and no total.
    const several =
      sum.value === null
        ? `${textOf(mean(one.view, total.used))} on average`
        : `${textOf(sum)} in total`;
    return `${nameOf(one)} (${isSeveral ? several : textOf(point(one.view, total.used[0] ?? ''))})`;
  };
  const working = calcOf(
    'How it is worked out',
    `This site divides ${say(part)} by ${say(whole)}: ${textOf(total)}.`,
    total,
  );
  const { limit } = request;
  const least = limit && percentOf(limit);
  let verdict = '';
  if (limit && least !== undefined) {
    const isSo =
      (limit.orEqual && total.value === least) ||
      (limit.side === 'below' ? total.value < least : total.value > least);
    verdict = `, which is ${isSo ? '' : 'not '}${limitText(limit, `${least}%`)}`;
  }
  return draft(
    'answer',
    `${headline(subject, time)}: ${verdict && (verdict.includes(' not ') ? 'no, ' : 'yes, ')}${textOf(total)}${verdict}`,
    `${headline(subject, time)}${isSeveral ? ', the total of one divided by the total of the other' : ''}`,
    'share',
    [working, ...table, ...notes],
    [{ ...total, measures: own ? [] : total.measures }, ...results],
  );
}

/** Different units, or two publishers who do not count in the same way. */
function whyNoShare(part: Part, whole: Part, ctx: Context): string | undefined {
  if (!isAlike([part, whole]))
    return `${unitsOf([part, whole])}, so one is no percentage of the other.`;
  const [first, second] = [part, whole].map(({ view }) => publisherOf(view, ctx));
  if (first === second) return undefined;
  return `${capital(nameOf(part))} comes from ${first} and ${nameOf(whole)} from ${second}. They may count in different ways, so a percentage could mislead. ${capital(nameOf(part))}: ${part.view.measure.description}`;
}
