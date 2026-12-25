// Works out the page of one state from the records.
import { formatList } from '../../../shared/format.ts';
import { gasLayers, mapTargets } from '../../../shared/links.ts';
import { oncePer } from '../../../shared/once.ts';
import { labelInText, upperFirst } from '../../../shared/words.ts';
import { stateMap, stateOutline } from '../../components/map/maps.ts';
import type { MissingItem } from '../../components/missing/missing.tsx';
import { shapeState, statusNames, type AssetStatus } from '../../components/layer-shape/shapes.ts';
import { linkLabel } from '../../lib/link-label.ts';
import { kindInText, stateInText, stateTitle } from '../../lib/places.ts';
import type { RecordOf, Site } from '../../lib/site.ts';
import { firstSentence } from '../../lib/text.ts';
import { hasCoast, neighboursOf } from './borders.ts';
import { zones } from './parameters.ts';
import type { FacilityRow, KindGroup, SeaRow, StateProps } from './state.tsx';
import { countInText, describeCounts, describeKinds, summaryOf, type Summary } from './summary.ts';

type Asset = RecordOf<'assets'>;
type State = RecordOf<'states'>;

/** So many of one kind stand on the page. The list of facilities has them all. */
const mostOfKind = 14;
/** The same for the facilities at sea. */
const mostAtSea = 10;
const mostRoutes = 6;

const stateCache = oncePer<Site, WeakMap<State, StateProps>>(() => new WeakMap());

export function loadState(site: Site, state: State): StateProps {
  const cache = stateCache(site);
  const cached = cache.get(state);
  if (cached) return cached;
  const props = buildState(site, state);
  cache.set(state, props);
  return props;
}

function buildState(site: Site, state: State): StateProps {
  const summary = summaryOf(site, state.id);
  const { count, running, kinds } = summary;
  const own = kinds.flatMap(({ records }) => records);
  const withForm = (form: ReturnType<typeof shapeState>) =>
    own.filter(({ status }) => shapeState(status) === form).length;
  const [only] = own;
  return {
    id: state.id,
    title: stateTitle(state),
    inText: stateInText(state),
    capital: state.capital,
    zone: { id: state.zone, label: zones[state.zone] },
    count,
    running,
    parts: describeKinds(summary),
    ...(only && count === 1
      ? {
          only: {
            id: only.id,
            name: only.name,
            form: `${kindInText(site.get('layers', only.layer), 1)}, ${labelInText(statusNames[only.status])}`,
          },
        }
      : {}),
    kinds: kinds.map(({ layer, records }) => toGroup(site, state, layer, records)),
    shared: own.filter(({ states }) => states.length > 1).length,
    ...(count ? { map: stateMap(site, state.id) } : { outline: stateOutline(site, state.id) }),
    statuses: (Object.keys(statusNames) as AssetStatus[]).flatMap((status) => {
      const number = own.filter((asset) => asset.status === status).length;
      return number ? [[status, number] as const] : [];
    }),
    forms: {
      running: withForm('running'),
      stopped: withForm('stopped'),
      unknown: withForm('unknown'),
      approximate: own.filter(({ precision }) => precision === 'region').length,
      lines: own.filter(({ route }) => route).length,
    },
    ...(hasCoast(site.ground, state.id) ? { sea: seaOff(site, state, own) } : {}),
    gaps: gapsOf(site, summary),
    routes: routesFor(site, summary),
    neighbours: neighboursOf(site.ground, state.id)
      .map((id) => site.get('states', id))
      .sort((a, b) => a.name.localeCompare(b.name, 'en'))
      .map((neighbour) => ({
        id: neighbour.id,
        title: stateTitle(neighbour),
        counts: describeCounts(summaryOf(site, neighbour.id)),
      })),
    noRecordMeans: site.get('topics', 'unmapped-asset').reason,
  };
}

function toGroup(
  site: Site,
  state: State,
  layer: RecordOf<'layers'>,
  records: readonly Asset[],
): KindGroup {
  return {
    layer,
    count: records.length,
    records: records.slice(0, mostOfKind).map((asset) => toRow(site, state, asset)),
  };
}

function toRow(
  site: Site,
  state: State,
  { id, name, status, statusAsOf, precision, operator, description, states }: Asset,
): FacilityRow {
  return {
    id,
    name,
    status,
    precision,
    what: withoutOperator(firstSentence(description), operator),
    ...(statusAsOf ? { statusAsOf } : {}),
    ...(operator ? { operator } : {}),
    also: states
      .filter((other) => other !== state.id)
      .map((other) => stateInText(site.get('states', other))),
  };
}

/** "An oil field in OML 25, operated by X." without its end, because X has a column of its own. */
export function withoutOperator(sentence: string, operator = ''): string {
  const [, start, name] = /^(.+?),? (?:operated|run) by ([^.,]+)\.$/.exec(sentence) ?? [];
  return start && name && operator.startsWith(name) ? `${start}.` : sentence;
}

// ---------- At sea ----------

/** A name in a text as a whole. The Niger Delta is no state. */
const isNamedIn = (name: string, text: string): boolean =>
  ` ${text.replaceAll('Niger Delta', '').replace(/[^\p{L}]+/gu, ' ')} `.includes(` ${name} `);

/** The facilities at sea whose place is told by the state, or that belong to a facility in it. */
function seaOff(site: Site, state: State, own: readonly Asset[]): NonNullable<StateProps['sea']> {
  const { id, name } = state;
  const near = site.assets
    .filter(
      (asset) =>
        asset.offshore &&
        !asset.states.includes(id) &&
        (isNamedIn(name, asset.geography) ||
          own.some(
            (other) => other.related?.includes(asset.id) || asset.related?.includes(other.id),
          )),
    )
    .sort((a, b) => a.name.localeCompare(b.name, 'en'));
  return {
    count: near.length,
    records: near.slice(0, mostAtSea).map((asset): SeaRow => ({
      ...toRow(site, state, asset),
      what: asset.geography,
      layer: site.get('layers', asset.layer),
    })),
  };
}

// ---------- What the site does not have ----------

/** Kinds of facilities that come with flaring and spills. */
const producing = ['field', 'terminal', 'processing', 'pipeline'];

function gapsOf(site: Site, { kinds }: Summary): MissingItem[] {
  const isProducing = kinds.some(({ layer }) => producing.includes(layer.id));
  return [
    toGap(site, 'state-production', 'Output'),
    toGap(site, 'fuel-prices', 'Fuel and gas prices'),
    {
      subject: 'State and local charges',
      reason:
        'The fee tables on this site are those of federal bodies. What a state or a local government charges is not covered here, and neither are its planning, building and fire approvals. They differ from place to place, so ask the state planning authority, the fire service and the local government before you choose a site.',
      links: ['fees', 'business'].map((to) => ({ to, label: linkLabel(site, to) })),
    },
    ...(isProducing
      ? [toGap(site, 'flaring-detail', 'Gas flaring'), toGap(site, 'spill-detail', 'Oil spills')]
      : []),
  ];
}

/** Every page of a state would lead to the list of states here. */
const toGap = (site: Site, topic: string, subject: string): MissingItem => {
  const { reason, nearest } = site.get('topics', topic);
  return {
    subject,
    reason,
    links: nearest.filter(({ to }) => to !== 'states').map(({ label, to }) => ({ to, label })),
  };
};

// ---------- Business routes ----------

const inOrder = oncePer((site: Site) =>
  [...site.routes].sort((a, b) => a.name.localeCompare(b.name, 'en')),
);

/** The routes that go with what is on record here, the closest first, then those with most to show. */
function routesFor(site: Site, { count, kinds }: Summary): StateProps['routes'] {
  const own = kinds.flatMap(({ records }) => records);
  const found = inOrder(site).flatMap((route) => {
    const targets = mapTargets(route);
    const named = own.filter(({ id }) => targets.includes(id));
    const matching = kinds.flatMap((kind) => {
      const place = targets.findIndex(
        (target) => target === kind.layer.id || (target === 'gas' && isGas(kind.layer)),
      );
      return place < 0 ? [] : [{ kind, place }];
    });
    if (!named.length && !matching.length && !(targets.includes('all') && count > 1)) return [];
    // The single records of a route are all as close as the first of them.
    const record = named.length ? targets.findIndex((id) => site.find('assets', id)) : Infinity;
    const layer = Math.min(...matching.map(({ place }) => place));
    return [
      {
        ...route,
        rank: Math.min(record, layer),
        size: matching.reduce((sum, { kind }) => sum + kind.records.length, named.length),
        fits:
          record < layer
            ? `${formatList(named.map(({ name }) => name))} ${named.length > 1 ? 'are' : 'is'} on record here`
            : matching.length
              ? `${upperFirst(formatList(matching.map(({ kind }) => countInText(kind))))} on record here`
              : 'Goes with every kind of facility on record here',
      },
    ];
  });
  return found
    .sort((a, b) => (a.rank === b.rank ? b.size - a.size : a.rank - b.rank))
    .slice(0, mostRoutes)
    .map(({ id, name, fits }) => ({ id, name, fits }));
}

const isGas = ({ id }: { id: string }) => gasLayers.includes(id);
