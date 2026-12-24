// Which facilities a map shows. The list beside a map filters with the same function, so that the
// two never differ.
import type { MapLayer, MapRecord } from '../../../shared/map-records.ts';

export interface MapFilter {
  /** Ids of the layers. Left out or empty: all of them. */
  layers?: readonly string[] | undefined;
  /** The id of a state. */
  state?: string | undefined;
  /** What the sources report about it. */
  status?: MapRecord['status'] | '' | undefined;
  /** Words that the reader typed: a name, another name, an operator or a state. */
  q?: string | undefined;
}

/** What the words can be found in. */
export interface MapWords {
  layers: readonly Pick<MapLayer, 'id' | 'label' | 'singular'>[];
  states: readonly { id: string; name: string }[];
}

const simplify = (text: string): string =>
  text
    .normalize('NFKD')
    .replace(/[\p{Mark}'’]/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

/** The facilities that fit, in the order in which they came. */
export function filterRecords<
  Item extends Pick<
    MapRecord,
    'name' | 'aliases' | 'layer' | 'geography' | 'states' | 'operator' | 'offshore' | 'status'
  >,
>(records: readonly Item[], { layers, state, status, q = '' }: MapFilter, words: MapWords): Item[] {
  const wanted = simplify(q).split(' ').filter(Boolean);
  const nameOf = (list: readonly { id: string; name: string }[], id: string) =>
    list.find((item) => item.id === id)?.name ?? '';
  return records.filter((record) => {
    if (layers?.length && !layers.includes(record.layer)) return false;
    if (state && !record.states.includes(state)) return false;
    if (status && record.status !== status) return false;
    if (!wanted.length) return true;
    const layer = words.layers.find(({ id }) => id === record.layer);
    const text = ` ${simplify(
      [
        record.name,
        ...record.aliases,
        record.operator,
        record.geography,
        layer?.label,
        layer?.singular,
        ...record.states.map((id) => nameOf(words.states, id)),
        record.offshore ? 'offshore' : '',
      ].join(' '),
    )}`;
    // Every word has to be the start of a word on record.
    return wanted.every((word) => text.includes(` ${word}`));
  });
}

export const isFiltered = ({ layers, state, status, q }: MapFilter): boolean =>
  Boolean(layers?.length || state || status || q?.trim());
