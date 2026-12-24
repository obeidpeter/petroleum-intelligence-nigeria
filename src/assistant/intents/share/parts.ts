// What a figure is made up of: "breakdown of gas production", or the shares of several parts in one
// whole. The parts come from the balances in data/balances/, and from the measures that say which one
// they are a part of.
import type {
  Block,
  Calculation,
  Cell,
  Context,
  Draft,
  SeriesView,
  Span,
  TaggedQuestion,
} from '../../contract.ts';
import { compositionsOf, isPartOf, share, type Composition } from '../../engine/index.ts';
import { textBlock } from '../../respond/blocks.ts';
import { headline, listOf, nameInText, resultText, upperFirst } from '../../respond/words.ts';
import { askedIn } from '../asked.ts';
import {
  figureBlocks,
  latestOfAll,
  nameOf,
  partOf,
  queryOf,
  replyOf,
  summaryOf,
  timeOf,
  titleTime,
  type Part,
} from '../figures.ts';

/** One way to divide a figure. */
interface Way extends Composition {
  /** Parts that no balance adds up, such as the users of gas supply. */
  isOpen?: true;
}

export interface PartsRequest {
  whole: SeriesView;
  /** Empty when the source gives no parts. */
  ways: Way[];
  periods: Span<'period'>[];
  uses: Span[];
}

export function readParts(question: TaggedQuestion, context: Context): PartsRequest | undefined {
  const asked = askedIn(question);
  if (!asked || asked.ruledOut.length || asked.units.length) return undefined;
  const { measures, periods, operations } = asked;
  const views = measures.flatMap(({ value: { ids } }) =>
    ids.length === 1 ? (context.measures.get(ids[0] as string) ?? []) : [],
  );
  const [first, ...others] = views;
  if (!first || views.length < measures.length) return undefined;
  const isAll = (name: string) =>
    operations.length > 0 && operations.every(({ value }) => value.name === name);
  const uses = [...measures, ...periods, ...operations];

  // "The share of domestic gas sales and gas exports in gas utilised"
  if (isAll('share') && others.length > 1) {
    const whole = views.find(({ measure: { id } }) =>
      views.every(({ measure }) => measure.id === id || isPartOf(measure.id, id, context)),
    );
    const parts = views.flatMap((view) => (view === whole ? [] : view.measure.id));
    return whole && { whole, ways: [{ whole: '', parts, exceptions: [] }], periods, uses };
  }

  if (!isAll('parts')) return undefined;
  // "Break down the rigs" is about all of them, and not only the active ones.
  const { partOf: larger, quantity } = first.measure;
  const total = quantity === 'count' ? context.measures.get(larger ?? '') : undefined;
  const whole = total ?? first;
  const all = waysOf(whole, context);
  const ways = all.filter(({ parts }) => others.every((view) => parts.includes(view.measure.id)));
  return ways.length || !others.length ? { whole, ways, periods, uses } : undefined;
}

function waysOf({ measure: { id } }: SeriesView, context: Context): Way[] {
  const ways = compositionsOf(id, context);
  const parts = [...context.measures.values()].flatMap(({ measure }) =>
    measure.partOf === id ? [measure.id] : [],
  );
  return ways.length || !parts.length ? ways : [{ whole: id, parts, exceptions: [], isOpen: true }];
}

export function answerParts({ whole, ways, periods }: PartsRequest, context: Context): Draft {
  const { measure } = whole;
  const viewOf = (id: string) => context.measures.get(id) as SeriesView;
  const ids = [...new Set(ways.flatMap(({ parts }) => parts))];
  // Without a time, it is the latest month in which every part has a figure.
  const complete = periods.length ? undefined : latestOfAll([whole, ...ids.map(viewOf)]);
  const { months } = complete ? { months: [complete] } : partOf(whole, periods);
  const partFor = (view: SeriesView): Part => ({ id: view.measure.id, view, periods, months });
  const own = partFor(whole);
  const total = summaryOf(own, context);
  const name = nameInText(measure);
  const time = timeOf(own);
  const reply = (draft: Omit<Parameters<typeof replyOf>[2], 'reading' | 'operation'>): Draft => ({
    ...replyOf([own], context, {
      ...draft,
      reading: `${headline(`Parts of ${name}`, time)}${complete && ids.length ? ', the latest month in which all of them have a figure' : ''}`,
      operation: 'share',
    }),
    query: queryOf('share', [own, ...ids.map((id) => partFor(viewOf(id)))], draft.results),
  });

  const isPublished = total.result.value !== null;
  if (!ids.length || !isPublished)
    return reply({
      kind: 'not_covered',
      title: isPublished ? `No breakdown of ${name}` : headline(`No figure for ${name}`, time),
      blocks: [
        ...(ids.length ? [] : [textBlock('Why', `The source gives ${name} without its parts.`)]),
        ...figureBlocks([total]),
      ],
      results: [total.result],
    });

  const rows = new Map(
    ids.map((id) => {
      const { result } = summaryOf(partFor(viewOf(id)), context);
      return [id, { id, result, percent: share(viewOf(id), whole, months) }] as const;
    }),
  );
  /** The largest first. */
  const rowsOf = ({ parts }: Way) =>
    parts
      .flatMap((id) => rows.get(id) ?? [])
      .toSorted((a, b) => (b.result.value ?? 0) - (a.result.value ?? 0));
  const { unit, digits, value } = total.result;
  const tables = ways.map((way): Block => ({
    type: 'table',
    label: headline(way.title ?? name, time),
    columns: [
      { label: 'Part' },
      { label: 'Amount', kind: 'number', unit, digits },
      { label: 'Share', kind: 'number', unit: '%', digits: 2 },
    ],
    rows: [
      ...rowsOf(way).map(({ id, result, percent }): Cell[] => [
        viewOf(id).measure.name,
        result.value,
        percent.value,
      ]),
      [`${measure.name}, the whole`, value, 100],
    ],
  }));
  const notes = ways.flatMap((way) => {
    const lacking = rowsOf(way).filter(({ result }) => result.value === null);
    return [
      ...(lacking.length
        ? [
            `There is no figure for ${listOf(
              lacking.map(({ id }) => nameOf({ view: viewOf(id) })),
              'or',
            )} in ${time}.`,
          ]
        : []),
      ...(way.isOpen ? ['These parts are not all of it, so they do not add up to the whole.'] : []),
      ...way.exceptions.flatMap(({ period, note }) => (months.includes(period) ? [note] : [])),
    ];
  });
  const said = rowsOf(ways[0] as Way).map(
    ({ id, percent }) =>
      `${nameInText(viewOf(id).measure)} ${percent.value === null ? 'no figure' : resultText(percent)}`,
  );
  const results: Calculation[] = [total.result, ...[...rows.values()].map(({ result }) => result)];
  return reply({
    title: `${upperFirst(headline(name, titleTime([own]) ?? time))}: ${listOf(said)}`,
    blocks: [...tables, ...(notes.length ? [textBlock('What to know', notes.join(' '))] : [])],
    results,
  });
}
