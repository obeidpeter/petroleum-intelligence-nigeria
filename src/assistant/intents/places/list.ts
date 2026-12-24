// Lists of map records with their number in the title. Every reply says that the map is a
// selection, because "3 refineries" is easily read as all there are.
import type { Context, DraftBlock } from '../../contract.ts';
import { basisText, capacityText, statusText } from '../../../shared/asset-words.ts';
import { sentencesBlock, type Maybe } from '../../respond/blocks.ts';
import { listOf, lowerFirst, upperFirst } from '../../respond/words.ts';
import { certain, likely } from '../confidence.ts';
import type { Reader } from '../phrases.ts';
import {
  idsOf,
  inShort,
  isDesign,
  notClosed,
  planOf,
  placesOf,
  type Asset,
  type Plan,
} from './facts.ts';
import { bestOf } from './record.ts';
import { readSelection, type Names } from './selection.ts';

export function aboutLists(reader: Reader, names: Names, ctx: Context): Plan | null {
  const { data } = ctx;
  const selection = readSelection(reader, names, ctx);
  if (!selection) return null;
  const { layers, on, scope, found, status, states, isAtSea, isWho, isLoose } = selection;
  const { byState, isMost, order, events } = selection;
  const nounFor = (count: number) =>
    listOf(
      layers.map(({ singular, label }) =>
        lowerFirst((count === 1 ? singular : label).replace('&', 'and')),
      ),
      count === 1 ? 'or' : 'and',
    ) || `record${count === 1 ? '' : 's'}`;
  const count = scope.length;
  const nouns = `${nounFor(count)} ${on}`;
  const pages = states.length === 1 ? [`state/${states[0]}`] : [];

  // When none has the status, the reader sees what the sources say instead.
  let shown = found[0] ? found : scope;
  const [first] = shown;
  let title =
    status && first && count === 1
      ? `${first.name}: ${lowerFirst(statusText(first))}`
      : status
        ? `${found.length || 'None'} of the ${count} ${nouns} ${found[1] ? 'are' : 'is'} recorded as ${status}`
        : `${count > 1 ? count : `${first?.name}: the only`} ${nouns}`;
  const unknown = scope.filter((asset) => asset.status === 'not-stated').length;
  const dateOf = (asset: Asset) => events[0] && bestOf(asset, events, /\b(19|20)\d\d\b/).text;
  const dated = shown.filter(dateOf).length;
  let notes: Maybe<string>[] = [
    count === 1 && first?.description,
    states[2] && `States: ${placesOf(states, ctx)}.`,
    states[0] &&
      isAtSea &&
      'Offshore facilities are listed under no state, but many under the Niger Delta.',
    status &&
      unknown > 0 &&
      `${count > 1 ? `The status is not stated for ${unknown} of the ${count}. ` : ''}${notClosed}`,
    events[0] &&
      dated > 0 &&
      dated < shown.length &&
      'The others name none, or only the day of their source.',
    isWho && 'The company that runs a place may not own it or hold the lease.',
  ];
  let lists: DraftBlock[] | undefined;

  if (!first) {
    title = `No ${nounFor(1)} ${on}`;
  } else if (byState) {
    const counted = data.states
      .map(({ id, name }) => ({ id, name, own: shown.filter((it) => it.states.includes(id)) }))
      .filter(({ own }) => own.length)
      .sort((a, b) => b.own.length - a.own.length);
    const highest = counted[0]?.own.length;
    const most = counted.filter(({ own }) => own.length === highest);
    const kind = `${nounFor(2)} ${on}${status && ` recorded as ${status}`}`;
    title = isMost
      ? `${haveThe(most)} most ${kind}: ${highest}`
      : `The ${kind} are in ${counted.length} states: ${listOf(counted.map(({ name }) => name).sort())}`;
    const items = counted.map(({ id, name, own }) => ({
      text: `${name}, ${own.length}: ${allNames(own)}.`,
      to: `states/${id}`,
    }));
    lists = [{ type: 'list', label: 'By state', items }];
    const atSea = shown.filter(({ offshore }) => offshore);
    notes = [atSea[0] && `Offshore, in no state: ${allNames(atSea)}.`];
  } else if (order) {
    const sizeOf = ({ capacity }: Asset) => (capacity?.value ?? 0) * order;
    shown = shown.filter(({ capacity }) => capacity).sort((a, b) => sizeOf(b) - sizeOf(a));
    const [{ capacity } = first] = shown;
    // Litres and tonnes do not compare.
    if (!capacity || !shown[1] || shown.some((it) => it.capacity?.unit !== capacity.unit))
      return null;
    const best = shown.filter((it) => it.capacity?.value === capacity.value);
    title = `${haveThe(best)} ${order > 0 ? 'largest' : 'smallest'} capacity of the ${shown.length} ${nouns} that have one: ${capacityText(capacity)}`;
    notes = [`The other ${count - shown.length} may be larger or smaller.`, isDesign];
  } else if (
    isWho &&
    !on.includes('run by') &&
    first.operator &&
    shown.every((it) => it.operator === first.operator)
  )
    title += `, run by ${first.operator}`;

  // "When were the refineries built?" is not answered by their names.
  if (events[0] && first)
    title += dated ? `: a date for ${dated} of them` : ': the records name no date for this';

  lists ??= data.layers.flatMap(({ id, label }) => {
    const own = shown.filter((asset) => asset.layer === id);
    const items =
      // A long list has only the names.
      shown.length > 40
        ? [{ text: `${allNames(own)}.`, to: `map/${id}` }]
        : own.map((asset) => {
            const { id: own, name, capacity } = asset;
            const size = order && capacity && `${capacityText(capacity)}. ${basisText(capacity)}`;
            const text = [size, inShort(asset), dateOf(asset)].filter(Boolean).join(' ');
            return { text: `${name}: ${text}`, to: `map/${own}` };
          });
    return own[0]
      ? { type: 'list', label: `${label.replace('&', 'and')}, ${own.length}`, items }
      : [];
  });

  return planOf(reader, ctx, {
    kind: (!first || (events[0] && !dated)) && 'not_covered',
    sure: isLoose ? likely : certain,
    operation: order ? 'rank' : 'list',
    title,
    reading: `${upperFirst(nouns)}${status && `, ${status}`}.`,
    entities: [...pages, ...idsOf(shown)],
    pages: [...layers.map(({ id }) => `layer/${id}`), ...pages],
    blocks: [
      ...lists,
      sentencesBlock('What to know', ...notes),
      sentencesBlock(
        'What the map holds',
        ...data.site.notes.mapCoverage.split(/(?<=\.) /).slice(0, 2),
      ),
    ],
    // For a short list every source, and for a long one the main source of each record.
    cites: shown.flatMap(({ evidence, capacity }) => [
      ...(order && capacity ? [capacity] : []),
      ...evidence.slice(0, shown.length > 5 ? 1 : 9),
    ]),
  });
}

/** "Oben gas plant and Sapele gas plant have the". */
const haveThe = (items: readonly { name: string }[]) =>
  `${listOf(items.map(({ name }) => name))} ${items[1] ? 'have' : 'has'} the`;

const allNames = (assets: readonly Asset[]) => assets.map(({ name }) => name).join('; ');
