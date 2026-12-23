// What the map says. Marks and rings are pictures, so each has a label with everything it shows.
import { formatList } from '../../../shared/format.ts';
import type { MapLayer, MapRecord } from '../../../shared/map-records.ts';
import { statusNames } from '../layer-shape/shapes.ts';
import { shareOnePoint, type Group, type Placed } from './cluster.ts';

type Precision = MapRecord['precision'];

/** How exact a mark is, for the label of the mark and for the record. */
export const precisionWords: Record<Precision, string> = {
  site: 'the site, from a published point',
  locality: 'approximate, to the town or locality',
  region: 'approximate, an area only',
  corridor: 'approximate, on a sketched line',
};

/** Stands under every map, and is worked out from what the map shows. */
export function precisionNote(records: readonly { precision: Precision }[]): string {
  if (records.length && records.every(({ precision }) => precision === 'corridor'))
    return 'The line is drawn through named places. The pipe itself can run elsewhere.';
  const sites = records.filter(({ precision }) => precision === 'site').length;
  const shown = 'a town or an area, not a site';
  if (!records.length || sites === records.length) return '';
  if (!sites) return records.length === 1 ? `The mark shows ${shown}.` : `The marks show ${shown}.`;
  return `${sites * 2 < records.length ? 'Most' : 'Some'} marks show ${shown}.`;
}

export interface Names {
  layers: readonly MapLayer[];
  states: ReadonlyMap<string, string>;
}

/** "Oil & gas fields" inside a sentence. "LNG plants" stays as it is. */
const inSentence = (label: string) =>
  label.replace(/^\p{Lu}(?!\p{Lu})/u, (sign) => sign.toLowerCase());

export function markLabel({ record }: Placed, { layers }: Names, isChosen: boolean): string {
  const layer = layers.find(({ id }) => id === record.layer);
  return [
    `${record.name}${isChosen ? ', chosen' : ''}${layer ? `, ${inSentence(layer.singular)}` : ''}`,
    statusNames[record.status],
    `Position: ${precisionWords[record.precision]}`,
  ].join('. ');
}

/** "12 facilities in Rivers and Bayelsa". */
export function countWhere(members: readonly Placed[], { states }: Names): string {
  const counts = new Map<string, number>();
  for (const { record } of members)
    for (const state of record.states) counts.set(state, (counts.get(state) ?? 0) + 1);
  const most = [...counts].sort((a, b) => b[1] - a[1]).map(([id]) => states.get(id) ?? id);
  const more = most.length - 2;
  const places =
    more > 0
      ? `in ${most.slice(0, 2).join(', ')} and ${more} more ${more === 1 ? 'state' : 'states'}`
      : most.length
        ? `in ${formatList(most)}`
        : 'offshore';
  return `${members.length} ${members.length === 1 ? 'facility' : 'facilities'} ${places}`;
}

export function groupLabel(group: Group, names: Names, opensList: boolean): string {
  const { members } = group;
  const [first] = members;
  if (members.length === 1 && first) return markLabel(first, names, group.isChosen);
  const kinds = names.layers.flatMap(({ id, label, singular }) => {
    const count = members.filter(({ record }) => record.layer === id).length;
    return count ? [`${count} ${inSentence(count === 1 ? singular : label)}`] : [];
  });
  const running = members.filter(({ record }) => record.status === 'operating').length;
  return [
    `${countWhere(members, names)}: ${formatList(kinds)}`,
    `${running || 'None'} reported as operating`,
    opensList ? 'Enter lists them' : 'Enter zooms in',
  ].join('. ');
}

/** The title of a list of marks that no zoom can part. */
export const stackTitle = (members: readonly Placed[]): string =>
  shareOnePoint(members)
    ? `${members.length} facilities share this point`
    : `${members.length} facilities stand close together here`;

/** The sentence for the states whose names had no room. */
export const missingNames = (names: readonly string[]): string =>
  `${names.length === 1 ? 'State' : 'States'} without a name at this scale: ${[...names].sort().join(', ')}.`;

export const keyboardHelp =
  'Arrow keys move between the marks and Enter opens one. Page Down and Page Up go through all marks. ' +
  'Plus and minus zoom, Shift with an arrow moves the map, and 0 shows all of it.';
