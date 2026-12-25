// What replies about more than one figure share: how a figure is named, summed up over its months and
// put in the title, and what a reader has to know before setting two of them against each other.
import { factorText, readUnit } from '../../shared/conversion.ts';
import { daysInMonth, formatPeriods } from '../../shared/periods.ts';
import type {
  Block,
  Calculation,
  Context,
  Draft,
  Operation,
  ParsedQuery,
  SeriesView,
  Span,
} from '../contract.ts';
import { isPartOf, monthsAskedFor, overall, point, viewIn } from '../engine/index.ts';
import { calcOf, latestValue, statOf, prose, viewsTable } from '../respond/blocks.ts';
import { isOrAre, listOf, nameInText, textOf, capital } from '../respond/words.ts';
import { unique } from '../../shared/unique.ts';

/** One part of a question: a measure with its months. */
export interface Part {
  id: string;
  /** In the unit that was asked for. */
  view: SeriesView;
  /** Empty when the question names no time, which means the latest month. */
  periods: readonly Span<'period'>[];
  /** The months that this means, published or not. */
  months: readonly string[];
  /** Why the figure stays in its own unit. */
  refusal?: string;
}

/** A measure at these times, or in its latest month when there are none. */
export function partOf(view: SeriesView, periods: readonly Span<'period'>[]): Part {
  const months = periods.length
    ? periods.flatMap(({ value }) => monthsAskedFor(value, view))
    : [view.latest ?? []].flat();
  return { id: view.measure.id, view, periods, months: unique(months).sort() };
}

export const nameOf = ({ view }: Pick<Part, 'view'>): string => nameInText(view.measure);
export const namesOf = (parts: readonly Pick<Part, 'view'>[], joint = 'and'): string =>
  listOf(parts.map(nameOf), joint);

/** The time of a figure in words: "June 2026", "2026", "January to August 2026". */
export function timeOf({ periods, months }: Pick<Part, 'periods' | 'months'>): string {
  const [only, ...others] = periods;
  const label = !others.length && only?.value.form === 'span' ? only.value.label : undefined;
  return label ?? formatPeriods(months);
}

/** The latest month that all of them have, for a question without a time. */
export const latestOfAll = ([first, ...others]: readonly SeriesView[]): string | undefined =>
  first?.months.findLast((month) => others.every(({ points }) => points.has(month)));

/** The time that all of them have in common, if they do. */
export function commonTime(parts: readonly Part[]): string | undefined {
  const [first, ...others] = new Set(parts.map(timeOf));
  return others.length ? undefined : first;
}

/** The common time for a title. "2026 so far", when the last of its months are not published. */
export function titleTime(parts: readonly Part[]): string | undefined {
  const time = commonTime(parts);
  const isOpen = parts.some(({ view: { latest: last = '' }, months }) => {
    const [first = '', ...others] = months;
    return others.length > 0 && first <= last && (others.at(-1) as string) > last;
  });
  return time && isOpen ? `${time} so far` : time;
}

/**
 * The first line of a reply: "June 2026: crude oil 1,555.22 kb/d and gross gas 239,000 MMSCF", or
 * with its own time after each when they differ.
 */
export function titleOf(items: readonly { part: Part; text: string }[]): string {
  const time = titleTime(items.map((item) => item.part));
  const list = listOf(
    items.map(({ part, text }) => `${nameOf(part)} ${text}${time ? '' : ` (${timeOf(part)})`}`),
  );
  return capital(time ? `${time}: ${list}` : list);
}

/** The months with a figure, and single months that were asked for and have none. */
export const queryOf = (
  operation: Operation,
  parts: readonly Part[],
  results: readonly Calculation[],
): ParsedQuery => ({
  intent: 'series',
  operation,
  measures: parts.map((part) => part.id),
  periods: [
    ...results.flatMap((result) => result.used),
    ...parts.flatMap(({ periods }) =>
      periods.flatMap(({ value }) => (value.form === 'month' ? [value.month] : [])),
    ),
  ],
  entities: [],
});

/** A reply about these figures. It ends with what a reader has to know about them. */
export function replyOf(
  parts: readonly Part[],
  ctx: Context,
  {
    kind = 'answer',
    title,
    reading,
    operation,
    blocks,
    results,
  }: {
    kind?: 'answer' | 'not_covered';
    title: string;
    /** Without a full stop. */
    reading: string;
    operation: Operation;
    blocks: readonly Block[];
    results: readonly Calculation[];
  },
): Draft {
  return {
    kind,
    title,
    reading: `${capital(reading)}.`,
    query: queryOf(operation, parts, results),
    blocks: [
      ...blocks,
      ...cautionBlocks(parts, ctx),
      ...(kind === 'answer' ? meaningBlocks(parts) : []),
    ],
    results,
  };
}

/** One figure for the time of a measure, and how it came about. */
export interface Summary {
  part: Part;
  result: Calculation;
  /** One month, an average, a total, or for a percentage one total divided by the other. */
  by: 'month' | 'mean' | 'sum' | 'share';
}

/**
 * The months of a measure as one figure, as overall() puts it. `among` leaves out months that
 * another measure lacks. They still count as asked for.
 */
export function summaryOf(
  part: Part,
  ctx: Context,
  among?: readonly string[],
  wanted?: 'mean' | 'sum',
): Summary {
  const { view, months } = part;
  const [only, ...others] = months;
  if (only !== undefined && !others.length) return { part, by: 'month', result: point(view, only) };
  const { quantity, formula } = view.measure;
  const own = quantity === 'volume' ? 'sum' : formula?.kind === 'share' ? 'share' : 'mean';
  const result = overall(view, among ?? months, ctx, wanted);
  const missing = months.filter((month) => !result.used.includes(month));
  return { part, by: wanted ?? own, result: { ...result, asked: months, missing } };
}

/** "Total" and "Average", and nothing for a month or a percentage. */
export const summaryWord = { month: '', mean: 'Average', sum: 'Total', share: '' };

/** The figure as a block of its own. */
export function summaryBlock({ part: { view, months }, result, by }: Summary): Block {
  const [found] = result.points;
  if (by === 'month' && found) return statOf(view.measure, found);
  const text = result.value === null ? result.refusal : `${textOf(result)}${rhythm(view, by)}`;
  const time = formatPeriods(result.used.length ? result.used : months);
  return calcOf(
    capital(`${summaryWord[by]} ${nameInText(view.measure)}`.trim()),
    `${time}: ${text?.replace(/\.$/, '')}.`,
    result,
  );
}

/** The average of monthly amounts is one month's amount. */
export const rhythm = ({ measure }: SeriesView, by: Summary['by']): string =>
  by === 'mean' && measure.quantity === 'volume' ? ' a month' : '';

/** "Gross gas has no figure for October 2026 yet. The latest is ...", for each that lacks one. */
export function missingBlocks(parts: readonly Part[]): Block[] {
  const lines = parts.map((part) => {
    const { view, months } = part;
    const last = view.latest
      ? ` The latest month is ${formatPeriods([view.latest])}: ${latestValue(view)}.`
      : '';
    return `There is no figure for ${nameOf(part)} in ${formatPeriods(months)}.${last}`;
  });
  return lines.length ? [prose('Not published', lines.join(' '))] : [];
}

/** The figures that exist, or why there is no total of them, and which ones do not exist. */
export const figureBlocks = (summaries: readonly Summary[]): Block[] => [
  ...summaries.filter(({ result }) => result.used.length).map(summaryBlock),
  ...missingBlocks(
    summaries.filter(({ result }) => !result.used.length).map((summary) => summary.part),
  ),
];

/** Each figure in each month. */
export const byMonth = (parts: readonly Part[], months: readonly string[]): Block =>
  viewsTable(
    'By month',
    parts.map((part) => part.view),
    months,
  );

/** What a reader has to know before setting the figures against each other. */
export function cautions(parts: readonly Part[], ctx: Context): string[] {
  const nested = parts.flatMap((part) =>
    parts.filter((other) => isPartOf(part.id, other.id, ctx)).map((other) => ({ part, other })),
  );
  const publishers = new Map<string, Part[]>();
  for (const part of parts) {
    const name = publisherOf(part.view, ctx);
    publishers.set(name, [...(publishers.get(name) ?? []), part]);
  }
  return [
    ...nested.map(
      ({ part, other }) =>
        `${capital(nameOf(part))} ${isOrAre(nameOf(part))} part of ${nameOf(other)}.`,
    ),
    // Nobody sets a price against a volume, whoever publishes them.
    ...(publishers.size > 1 && isAlike(alike(parts))
      ? [
          `The figures have different publishers: ${listOf(
            [...publishers].map(([name, own]) => `${name} for ${namesOf(own)}`),
          )}. They may count in different ways.`,
        ]
      : []),
  ];
}

/** Who publishes a measure, in the short form that the site uses: "NUPRC". */
export function publisherOf({ measure }: SeriesView, { data, lexicon }: Context): string {
  const id = measure.sources[0];
  const publisher = data.sources.find((source) => source.id === id)?.publisher ?? '';
  const body = [...lexicon.bodies.values()].find((item) =>
    [item.name, ...item.aliases].includes(publisher),
  );
  return body?.aliases.find((alias) => /^\p{Lu}{2,}$/u.test(alias)) ?? publisher;
}

export const cautionBlocks = (parts: readonly Part[], ctx: Context): Block[] => {
  const lines = cautions(parts, ctx);
  const kept = parts.flatMap((part) =>
    part.refusal
      ? [`${capital(nameOf(part))} is given in ${part.view.measure.unit}. ${part.refusal}`]
      : [],
  );
  return [
    ...(kept.length ? [prose('Why it is in another unit', kept.join(' '))] : []),
    ...(lines.length ? [prose('How to compare them', lines.join(' '))] : []),
  ];
};

/** What each figure counts. More than three of these are not read by anybody. */
export const meaningBlocks = (parts: readonly Part[]): Block[] =>
  parts.length > 3
    ? []
    : [
        {
          type: 'list',
          label: 'What they cover',
          items: parts.map(({ view: { measure } }) => {
            const unit = plainUnits[measure.unit];
            return {
              text: `${measure.name}${unit ? `, in ${unit}` : ''}: ${measure.description}`,
            };
          }),
        },
      ];

/** The figure of one month as the source has it, and how the one in another unit follows from it. */
export function publishedBlocks(view: SeriesView, month: string, unit: string): Block[] {
  const { measure } = view;
  const result = point(view, month);
  if (result.value === null || measure.unit === unit) return [];
  const isDaily = (text: string) => readUnit(text)?.per === 'day';
  const days = daysInMonth(month);
  const steps = [
    `${measure.formula ? 'The calculation gives' : 'The source gives'} ${textOf(result)} for ${nameInText(measure)}, ${formatPeriods([month])}.`,
    isDaily(measure.unit) === isDaily(unit)
      ? undefined
      : `It is ${isDaily(unit) ? 'divided' : 'multiplied'} by the ${days} days of the month.`,
    factorText(measure.unit, unit),
  ];
  return [
    calcOf(
      measure.formula ? 'Calculated before conversion' : 'As published',
      steps.filter(Boolean).join(' '),
      result,
    ),
  ];
}

/** Whether all are in one unit. */
export const isAlike = ([first, ...rest]: readonly Part[]): boolean =>
  rest.every((part) => part.view.measure.unit === first?.view.measure.unit);

/** The same unit for all, where there is one. A monthly volume becomes a daily rate. */
export function alike<Own extends Part>(parts: readonly Own[]): Own[] {
  const [target] = parts.toSorted(
    (a, b) =>
      Number(b.view.measure.quantity === 'rate') - Number(a.view.measure.quantity === 'rate'),
  );
  if (!target || isAlike(parts)) return [...parts];
  const converted = parts.map((part): Own | undefined => {
    const view = viewIn(part.view, target.view.measure.unit);
    return view && { ...part, view };
  });
  return converted.every((part) => part !== undefined) ? converted : [...parts];
}

/** Units that a reader may not know, in words. */
const plainUnits: Readonly<Record<string, string>> = {
  'kb/d': 'thousand barrels a day (kb/d)',
  'mb/d': 'million barrels a day',
  MMSCF: 'million cubic feet a month (MMSCF)',
  'Bscf/d': 'billion cubic feet a day (Bscf/d)',
  'US$/barrel': 'US dollars a barrel',
};

/** "Oil and condensate is in thousand barrels a day and gross gas in million cubic feet a month." */
export const unitsOf = (parts: readonly Part[]): string =>
  `${capital(
    listOf(
      parts.map(({ view: { measure } }) => {
        const name = nameInText(measure);
        return `${name} ${isOrAre(name)} in ${plainUnits[measure.unit] ?? measure.unit}`;
      }),
    ),
  )}`;
