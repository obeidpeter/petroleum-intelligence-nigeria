// The real records twice, for the limits on sizes and times: as many again of everything that grows,
// with names and texts as long as the real ones, and figures for twice as many months.
import { addMonths } from '../../src/shared/periods.ts';
import type { Entity, SiteData } from '../../src/shared/types.ts';

/** The country has as many states as it has, and the map no more layers than shapes. */
export const fixed: readonly string[] = ['states', 'layers'] satisfies (keyof SiteData)[];

type Item = Record<string, unknown> & { id: string };
const isList = (value: unknown): value is Item[] =>
  Array.isArray(value) && value.every((item) => typeof (item as Item | null)?.id === 'string');

/** Every list of records in the data, by its name. */
export const listsOf = (data: SiteData): [name: string, records: readonly Item[]][] =>
  Object.entries(data).flatMap(([name, value]: [string, unknown]) =>
    isList(value) ? [[name, value]] : [],
  );

/** A second record that differs in its id and its name. What it refers to stays the same. */
function again(item: Item): Item {
  const copy: Item = { ...item, id: `${item.id}-again` };
  for (const field of ['name', 'title', 'term', 'label'])
    if (typeof copy[field] === 'string') copy[field] = `${copy[field]} (again)`;
  return copy;
}

const withEarlierMonths = (series: Entity.Series): Entity.Series => {
  const { observations } = series;
  const earlier = observations.map((item) => ({
    ...item,
    period: addMonths(item.period, -observations.length),
  }));
  return { ...series, observations: [...earlier, ...observations] };
};

export function twice(data: SiteData): SiteData {
  const doubled = Object.fromEntries(
    listsOf(data)
      .filter(([name]) => !fixed.includes(name))
      .map(([name, records]) => [name, records.flatMap((item) => [item, again(item)])]),
  ) as Partial<SiteData>;
  const all = { ...data, ...doubled };
  return { ...all, series: all.series.map(withEarlierMonths) };
}
