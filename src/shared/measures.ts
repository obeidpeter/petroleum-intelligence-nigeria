// Every measure in one list: the series in data/, and the measures worked out from them. All have
// the same shape, so nothing that shows or compares a measure needs to know which kind it is.
import type { DeepReadonly, Entity } from './types.ts';

export type Series = DeepReadonly<Entity.Series>;
export type Quantity = Series['quantity'];
export type MonthStatus = Entity.Observation['status'];

export interface MeasureMonth {
  /** YYYY-MM. */
  period: string;
  /** Null when there is no figure. */
  value: number | null;
  status: MonthStatus;
  /** Ids of the sources of this figure. */
  sources: readonly string[];
  note?: string;
  revisionNote?: string;
}

/** What a report of the publisher gives for a whole year. The months can give something else. */
export interface AnnualFigure {
  year: number;
  /** The average of a rate, the total of a volume, or a share. */
  value: number;
  /** The reports, by the ids of their sources, and the places in them. */
  cites: readonly { source: string; locator: string }[];
}

/** How a derived measure follows from two others. */
export type Formula =
  | { kind: 'difference'; from: string; minus: string }
  /** In percent. */
  | { kind: 'share'; part: string; whole: string };

export interface Measure {
  id: string;
  name: string;
  shortName: string;
  aliases: readonly string[];
  group: string;
  unit: string;
  /** Decides what may be calculated. Only volumes may be added up over months as they are. */
  quantity: Quantity;
  description: string;
  method?: string;
  /** Only for a derived measure. */
  formula?: Formula;
  /** The measure that includes this one. */
  partOf?: string;
  /** True when another measure is the main record of the same thing. */
  secondary: boolean;
  /** Place in a list of measures. Derived measures come after the series. */
  order: number;
  /** Decimal places to show. */
  digits: number;
  /** The larger unit for headline figures. A derived measure has none. */
  display?: Series['display'];
  /** Ids of all sources, the main one first. */
  sources: readonly string[];
  /** In order. A month that is not listed was never expected to have a figure. */
  months: readonly MeasureMonth[];
  /** In order. Left out when no report has a figure for a whole year. */
  annual?: readonly AnnualFigure[];
}

interface Derived extends Pick<Measure, 'id' | 'name' | 'shortName' | 'aliases' | 'description'> {
  formula: Formula;
}

/**
 * The derived measures. They are never stored in data/. One exists as soon as both measures in its
 * formula do. Each may use the ones above it.
 */
const derivedMeasures: readonly Derived[] = [
  {
    id: 'condensate',
    name: 'Condensate',
    shortName: 'Condensate',
    aliases: ['condensate production', 'condensate only'],
    description:
      'Condensate produced in Nigeria. This site works condensate out as oil and condensate minus crude oil. NUPRC’s table gives it in two parts, blended and unblended.',
    formula: { kind: 'difference', from: 'combined', minus: 'crude' },
  },
  {
    id: 'condensate-share',
    name: 'Condensate as a share of oil and condensate',
    shortName: 'Condensate share',
    aliases: ['share of condensate'],
    description: 'Condensate as a percentage of oil and condensate together.',
    formula: { kind: 'share', part: 'condensate', whole: 'combined' },
  },
  {
    id: 'domestic-share',
    name: 'Domestic gas sales as a share of gross gas production',
    shortName: 'Domestic share of gas',
    aliases: ['domestic share of gas production', 'share of gas sold locally'],
    description: 'Domestic gas sales as a percentage of gross gas production.',
    formula: { kind: 'share', part: 'domestic', whole: 'gas' },
  },
  {
    id: 'gas-flared-share',
    name: 'Flared gas as a share of gross gas production',
    shortName: 'Flared share of gas',
    aliases: ['share of gas flared', 'flaring rate'],
    description: 'Gas flared as a percentage of gross gas production.',
    formula: { kind: 'share', part: 'gas-flared', whole: 'gas' },
  },
  {
    id: 'gas-utilised-share',
    name: 'Utilised gas as a share of gross gas production',
    shortName: 'Utilised share of gas',
    aliases: ['share of gas utilised', 'gas utilisation rate'],
    description: 'Gas utilised as a percentage of gross gas production.',
    formula: { kind: 'share', part: 'gas-utilised', whole: 'gas' },
  },
];

/** The part of the site data that this file reads. */
export interface MeasureData {
  series: readonly Series[];
  /** Needed only when figures name the publisher file they come from. */
  releases?: readonly DeepReadonly<Entity.Release>[];
}

/** Every measure: the series in their order, then the derived ones. */
export function listMeasures({ series, releases = [] }: MeasureData): Measure[] {
  const releaseSources = new Map(releases.map((release) => [release.id, release.source]));
  const measures = new Map(series.map((item) => [item.id, fromSeries(item, releaseSources)]));
  const last = Math.max(0, ...[...measures.values()].map((measure) => measure.order));
  derivedMeasures.forEach((definition, index) => {
    const [first, second] = inputsOf(definition.formula).map((id) => measures.get(id));
    // A series with this id takes the place of the calculation.
    if (first && second && !measures.has(definition.id))
      measures.set(definition.id, derive(definition, first, second, last + 1 + index));
  });
  return [...measures.values()];
}

/** The two measures a formula needs: what is divided or reduced comes first. */
export const inputsOf = (formula: Formula): [first: string, second: string] =>
  formula.kind === 'share' ? [formula.part, formula.whole] : [formula.from, formula.minus];

/** The ids of the series behind a measure, in the order of its formula: a series is its own. */
export function seriesBehind(
  measures: ReadonlyMap<string, Pick<Measure, 'formula'>>,
  id: string,
): string[] {
  const formula = measures.get(id)?.formula;
  return formula
    ? unique(inputsOf(formula).flatMap((input) => seriesBehind(measures, input)))
    : [id];
}

function fromSeries(series: Series, releaseSources: Map<string, string>): Measure {
  const months = series.observations.map(
    ({ period, value, status, release, note, revisionNote }): MeasureMonth => ({
      period,
      value,
      status,
      sources: [releaseSources.get(release ?? '') ?? series.source],
      ...(note ? { note } : {}),
      ...(revisionNote ? { revisionNote } : {}),
    }),
  );
  return {
    id: series.id,
    name: series.name,
    shortName: series.shortName,
    aliases: series.aliases,
    group: series.group,
    unit: series.unit,
    quantity: series.quantity,
    description: series.description,
    ...(series.method ? { method: series.method } : {}),
    ...(series.partOf ? { partOf: series.partOf } : {}),
    secondary: series.secondary ?? false,
    order: series.display.order,
    digits: decimalsIn(series.observations),
    display: series.display,
    sources: [series.source],
    months,
    ...(series.annual
      ? {
          annual: series.annual.map(({ year, value, source, locator }) => ({
            ...{ year, value },
            cites: [{ source, locator }],
          })),
        }
      : {}),
  };
}

/** A file with fewer figures than this does not show how many decimals it has: 56.0 is kept as 56. */
const enoughFigures = 3;

/**
 * The decimal places that every publisher's file has, up to four. A file with more of them is shown
 * rounded, so that no figure of another file gets a digit that nobody published.
 */
function decimalsIn(observations: Series['observations']): number {
  const files = new Map<string, number[]>();
  for (const { value, release = '' } of observations)
    if (value !== null)
      files.set(release, [...(files.get(release) ?? []), String(value).split('.')[1]?.length ?? 0]);
  const all = [...files.values()];
  const telling = all.filter((decimals) => decimals.length >= enoughFigures);
  const most = (telling.length ? telling : [all.flat()]).map((file) => Math.max(0, ...file));
  return Math.min(4, ...most);
}

/** One measure in percent of another, month by month. Both have to be in the same unit. */
export const shareOf = (
  part: Measure,
  whole: Measure,
  names: Pick<Measure, 'name' | 'shortName'>,
): Measure =>
  derive(
    {
      ...names,
      id: `${part.id}/${whole.id}`,
      aliases: [],
      description: '',
      formula: { kind: 'share', part: part.id, whole: whole.id },
    },
    part,
    whole,
    part.order,
  );

function derive(definition: Derived, first: Measure, second: Measure, order: number): Measure {
  const { formula } = definition;
  const others = new Map(second.months.map((month) => [month.period, month]));
  const months = first.months.flatMap((a): MeasureMonth[] => {
    const b = others.get(a.period);
    if (!b) return [];
    const base = {
      period: a.period,
      sources: unique([...a.sources, ...b.sources]),
      ...notesOf([first, a], [second, b]),
    };
    if (a.value === null || b.value === null || (formula.kind === 'share' && b.value === 0))
      return [{ ...base, value: null, status: absent(a, b) }];
    return [{ ...base, value: apply(formula, a.value, b.value), status: combined(a, b) }];
  });
  const annual = (first.annual ?? []).flatMap((a): AnnualFigure[] => {
    const b = second.annual?.find(({ year }) => year === a.year);
    if (!b?.value) return [];
    const places = new Map([...a.cites, ...b.cites].map((cite) => [JSON.stringify(cite), cite]));
    const value = apply(formula, a.value, b.value);
    return [{ year: a.year, value, cites: [...places.values()] }];
  });
  return {
    ...definition,
    group: first.group,
    unit: formula.kind === 'share' ? '%' : first.unit,
    quantity: formula.kind === 'share' ? 'share' : first.quantity,
    secondary: false,
    order,
    digits: formula.kind === 'share' ? 2 : Math.max(first.digits, second.digits),
    sources: unique([...first.sources, ...second.sources]),
    months,
    ...(annual.length ? { annual } : {}),
  };
}

/** Works a figure out from two others. */
const apply = ({ kind }: Formula, a: number, b: number): number =>
  withoutNoise(kind === 'share' ? (a / b) * 100 : a - b);

/** The notes on both figures. Each names its measure, because the result is another one. */
function notesOf(
  ...inputs: readonly [measure: Measure, month: MeasureMonth][]
): Pick<MeasureMonth, 'note' | 'revisionNote'> {
  const join = (field: 'note' | 'revisionNote') =>
    inputs.reduce((notes, [{ name, formula }, { [field]: text }]) => {
      if (!text) return notes;
      // The note of a derived measure has the names already, and may include that of the other.
      const own = formula ? text : `${name}: ${text}`;
      return notes.includes(own) ? notes : `${notes} ${own}`.trim();
    }, '');
  const [note, revisionNote] = [join('note'), join('revisionNote')];
  return { ...(note ? { note } : {}), ...(revisionNote ? { revisionNote } : {}) };
}

const unique = (ids: readonly string[]) => [...new Set(ids)];

const absent = (a: MeasureMonth, b: MeasureMonth): MonthStatus =>
  [a.status, b.status].includes('not_yet_published') ? 'not_yet_published' : 'missing';

/** A result is only as final as the least final figure in it. */
const combined = (a: MeasureMonth, b: MeasureMonth): MonthStatus =>
  (['provisional', 'revised'] as const).find((status) => [a.status, b.status].includes(status)) ??
  'reported';

/** Takes away the error of binary fractions: 194.32 instead of 194.31999999999994. */
export const withoutNoise = (value: number): number => Number(value.toPrecision(12));
