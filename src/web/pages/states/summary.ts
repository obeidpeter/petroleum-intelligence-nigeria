// What is on record in one state, counted once for every page that says it: the list of states, the
// page of the state, and its neighbours.
import { oncePer } from '../../../shared/once.ts';
import type { Entity } from '../../../shared/types.ts';
import { kindInText } from '../../lib/places.ts';
import type { RecordOf, Site } from '../../lib/site.ts';

export interface Kind {
  layer: RecordOf<'layers'>;
  records: readonly RecordOf<'assets'>[];
}

export interface Summary {
  count: number;
  /** How many of them a source reports as operating. */
  running: number;
  /** Each kind that the state has, in the order of the map. */
  kinds: readonly Kind[];
}

const isRunning = ({ status }: { status: Entity.Asset['status'] }) => status === 'operating';

const summaries = oncePer((site: Site) => {
  const layers = [...site.layers].sort((a, b) => a.order - b.order);
  return new Map(
    site.states.map(({ id }): [string, Summary] => {
      const own = [...site.inState(id)].sort((a, b) => a.name.localeCompare(b.name, 'en'));
      const kinds = layers
        .map((layer) => ({ layer, records: own.filter((record) => record.layer === layer.id) }))
        .filter(({ records }) => records.length);
      return [id, { count: own.length, running: own.filter(isRunning).length, kinds }];
    }),
  );
});

export function summaryOf(site: Site, state: string): Summary {
  const summary = summaries(site).get(state);
  if (!summary) throw new RangeError(`There is no state "${state}"`);
  return summary;
}

/** "No facility", "one facility", "12 facilities". */
export const facilities = (count: number): string =>
  count === 0 ? 'no facility' : count === 1 ? 'one facility' : `${count} facilities`;

/** "12 facilities, 8 of them operating". */
export function describeCounts({ count, running }: Summary): string {
  if (!count) return 'no facility on record';
  if (count === 1) return `one facility, ${running ? 'operating' : 'not reported as operating'}`;
  // A status that is not stated is no report that it stands still.
  if (!running) return `${count} facilities, none reported as operating`;
  return `${count} facilities, ${running === count ? 'all' : running} of them operating`;
}

/** "6 oil and gas fields", "one LNG plant". */
export const countInText = ({ layer, records }: Kind): string =>
  `${records.length === 1 ? 'one' : records.length} ${kindInText(layer, records.length)}`;

/** So many kinds are named in a sentence. */
const most = 3;

/**
 * "6 oil and gas fields", "6 gas power stations" and "14 others", the largest number first. Each has
 * the id of the place on the page of the state where they stand. The others have the counts of all
 * kinds there.
 */
export function describeKinds({ count, kinds }: Summary): { text: string; place: string }[] {
  const largest = [...kinds].sort((a, b) => b.records.length - a.records.length);
  // One more kind takes no more room than the words that there are others.
  const named = largest.length > most + 1 ? largest.slice(0, most) : largest;
  const rest = count - named.reduce((sum, { records }) => sum + records.length, 0);
  return [
    ...named.map((kind) => ({ text: countInText(kind), place: `kind-${kind.layer.id}` })),
    ...(rest ? [{ text: `${rest} ${rest === 1 ? 'other' : 'others'}`, place: 'kinds' }] : []),
  ];
}
