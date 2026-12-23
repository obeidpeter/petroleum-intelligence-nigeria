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
      'Condensate, as the difference between the combined figure and crude oil. The source gives no separate figure.',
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
    digits: decimalsIn(months),
    display: series.display,
    sources: [series.source],
    months,
  };
}

/** The most decimal places in the figures, up to four. */
const decimalsIn = (months: readonly MeasureMonth[]) =>
  Math.min(4, Math.max(0, ...months.map(({ value }) => String(value).split('.')[1]?.length ?? 0)));

function derive(definition: Derived, first: Measure, second: Measure, order: number): Measure {
  const { formula } = definition;
  const others = new Map(second.months.map((month) => [month.period, month]));
  const months = first.months.flatMap((a): MeasureMonth[] => {
    const b = others.get(a.period);
    if (!b) return [];
    const base = { period: a.period, sources: unique([...a.sources, ...b.sources]) };
    if (a.value === null || b.value === null || (formula.kind === 'share' && b.value === 0))
      return [{ ...base, value: null, status: absent(a, b) }];
    const value = formula.kind === 'share' ? (a.value / b.value) * 100 : a.value - b.value;
    return [{ ...base, value: withoutNoise(value), status: combined(a, b) }];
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
  };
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
