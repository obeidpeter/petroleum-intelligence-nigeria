// "Working refineries", "which terminals are shut": a kind of facility and a status. Nothing on the
// site has such a name, so the facilities themselves are the answer, as the map lists them.
import { formatList } from '../../../shared/format.ts';
import { oncePer } from '../../../shared/once.ts';
import { labelInText, upperFirst } from '../../../shared/words.ts';
import { statusNames, type AssetStatus } from '../../components/layer-shape/shapes.ts';
import type { RecordOf, Site } from '../../lib/site.ts';
import { simplify, tellingWords } from '../../lib/words.ts';

type Asset = RecordOf<'assets'>;
type Layer = Site['layers'][number];
type State = Site['states'][number];

export interface ByStatus {
  /** "Refineries in Rivers, not running". */
  title: string;
  layer: Layer;
  status: AssetStatus;
  state?: State;
  /** The facilities with this status, by name. */
  found: readonly Asset[];
  /** What the list leaves out, so that nobody takes it for all there are: a sentence or two. */
  says: string;
}

/** After the kind only: "depots open" asks for a status, and "open a depot" is a plan. */
const verbs = ['work', 'run', 'operate', 'open'];
const running = [
  ...verbs,
  ...['working', 'running', 'operating', 'operational', 'active', 'producing'],
  ...['functional', 'functioning', 'function', 'up running'],
];
const not = ['not', 'no longer', 'non', 'dont', 'doesnt', 'arent', 'isnt', 'never'];

/** What people say for each status. The words are compared without "are", "which" and the like. */
const said: Readonly<Partial<Record<AssetStatus, readonly string[]>>> = {
  operating: running,
  idle: [
    ...running.flatMap((word) => not.map((no) => `${no} ${word}`)),
    ...['idle', 'shut', 'shut down', 'shutdown', 'closed', 'closed down', 'down', 'stopped'],
    ...['inactive', 'dormant', 'moribund', 'broken'],
  ],
  rehabilitation: ['being restored', 'under repair', 'being repaired', 'under rehabilitation'],
  'under-construction': ['under construction', 'being built', 'unfinished', 'not finished'],
  commissioning: ['starting up', 'starting', 'being commissioned'],
  planned: ['planned', 'proposed', 'future', 'upcoming'],
};

/** They change nothing: a status is always the newest that a source reported, and in Nigeria. */
const besides = new Set(
  'still now currently today presently nigeria nigerian country state'.split(' '),
);

const reduce = (text: string): string =>
  tellingWords(simplify(text).split(' '))
    .filter((word) => !besides.has(word))
    .join(' ');

const statuses = new Map(
  Object.entries(said).flatMap(([status, all]) =>
    all.map((words) => [reduce(words), status as AssetStatus]),
  ),
);

/** Every name of a kind and of a state, the longest first: "gas field" before "field". */
const namesOf = oncePer((site: Site) => ({
  layers: byLength(
    site.layers.map((layer) => [layer, [layer.label, layer.singular, ...(layer.aliases ?? [])]]),
  ),
  states: byLength(site.states.map((state) => [state, [state.name, ...state.aliases]])),
}));

function byLength<Item>(items: readonly (readonly [Item, readonly string[]])[]) {
  return items
    .flatMap(([item, names]) => names.map((name) => ({ item, name: reduce(name) })))
    .filter(({ name }) => name)
    .sort((a, b) => b.name.length - a.name.length);
}

/** Finds the first of the names that the text has, and what stands on both sides of it. */
function take<Item>(text: string, names: readonly { item: Item; name: string }[]) {
  const found = names.find(({ name }) => ` ${text} `.includes(` ${name} `));
  const [before = '', after = ''] = found ? ` ${text} `.split(` ${found.name} `, 2) : [text];
  return { item: found?.item, before: before.trim(), after: after.trim() };
}

/** Undefined unless the words are a kind of facility and a status, with a state or without one. */
export function byStatus(site: Site, typed: string): ByStatus | undefined {
  const names = namesOf(site);
  const { item: layer, before, after } = take(reduce(typed), names.layers);
  if (!layer) return undefined;
  const { item: state, ...rest } = take(`${before} ${after}`.trim(), names.states);
  const words = `${rest.before} ${rest.after}`.trim();
  const status = statuses.get(words);
  if (!status || (before && verbs.some((verb) => ` ${words}`.endsWith(` ${verb}`))))
    return undefined;

  const all = site.assets.filter(
    (asset) => asset.layer === layer.id && (!state || asset.states.includes(state.id)),
  );
  const found = all
    .filter((asset) => asset.status === status)
    .sort((a, b) => a.name.localeCompare(b.name, 'en'));
  return {
    title: `${layer.label}${state ? ` in ${state.name}` : ''}, ${labelInText(statusNames[status])}`,
    layer,
    status,
    ...(state ? { state } : {}),
    found,
    says: describe(layer, state, status, all, found.length),
  };
}

/**
 * "5 of the 12 refineries on the map are reported as operating. Of the others, 2 are under
 * construction, 1 is planned and 4 are not running."
 */
function describe(
  layer: Layer,
  state: State | undefined,
  status: AssetStatus,
  all: readonly Asset[],
  count: number,
): string {
  const where = `on the map${state ? ` in ${state.name}` : ''}`;
  const kind = labelInText(all.length === 1 ? layer.singular : layer.label);
  const [only] = all;
  if (!only) return `The site has no ${labelInText(layer.singular)} ${where}.`;
  if (all.length === 1)
    return only.status === 'not-stated'
      ? `For the only ${kind} ${where}, the sources state no status.`
      : `The only ${kind} ${where} is reported as ${labelInText(statusNames[only.status])}.`;

  const asked = labelInText(statusNames[status]);
  if (count === all.length) return `All ${count} ${kind} ${where} are reported as ${asked}.`;
  const numberOf = (id: AssetStatus) => all.filter((asset) => asset.status === id).length;
  const others = (Object.keys(statusNames) as AssetStatus[]).flatMap((id) => {
    const number = numberOf(id);
    if (id === status || id === 'not-stated' || !number) return [];
    return [`${number} ${number === 1 ? 'is' : 'are'} ${labelInText(statusNames[id])}`];
  });
  const unknown = numberOf('not-stated');
  if (unknown === all.length)
    return `The sources state no status for any of the ${unknown} ${kind} ${where}.`;
  const rest = [
    ...(others.length ? [formatList(others)] : []),
    ...(unknown ? [`for ${unknown} the sources state no status`] : []),
  ].join(', and ');
  return [
    `${count || 'None'} of the ${all.length} ${kind} ${where} ${count > 1 ? 'are' : 'is'} reported as ${asked}.`,
    count ? `Of the others, ${rest}.` : `${upperFirst(rest)}.`,
  ].join(' ');
}
