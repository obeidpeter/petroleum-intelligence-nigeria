// Who comes here: someone who heard the name of a terminal, a plant or a pipeline, a reader who
// wants to know what stands in a state, and a writer or an analyst who must not claim more than is
// known. They ask where it is, what else is there, who runs it, whether it runs, and how sure that
// is. The first screen therefore has a field for the name, the state, the layers with their counts,
// the map, and the list. After one press it has the record: status with its day, how exact the
// place is, operator, and what supports it.
import { formatList } from '../../../shared/format.ts';
import { oncePer } from '../../../shared/once.ts';
import { toRecordDetails } from '../../../shared/record-details.ts';
import { statusNames } from '../../components/layer-shape/shapes.ts';
import { filterRecords } from '../../components/map/filter.ts';
import { mapRecords, startMap, stateBox } from '../../components/map/maps.ts';
import {
  boxAround,
  readPlace,
  viewOfRecord,
  type Box,
  type Size,
  type View,
  type ViewName,
} from '../../components/map/view.ts';
import { entriesOf } from '../../lib/entries.ts';
import type { PageModule, PageRequest } from '../../lib/page.ts';
import { readQuery, writeQuery, type QueryNotice } from '../../lib/query.ts';
import type { Site } from '../../lib/site.ts';
import { toDescription } from '../../lib/text.ts';
import type { AtlasProps } from './atlas.island.tsx';
import { findChosen, listRecords, writeLayers, type Listing, type Records } from './listing.ts';
import { MapPage, type MapProps } from './map.tsx';
import { mapParameters, statuses, viewParameter, type MapValues } from './parameters.ts';
import type { TableProps } from './table.tsx';
import { countWords, describeSubject, titleOf } from './words.ts';

/** So many names fit into a page of 200 KB. The script shows all of them. */
const mostNames = 200;
/** The same for the table. */
const mostRows = 220;

/** The records with the labels of the layers and the states, and the parameters that name them. */
const contentOf = oncePer((site: Site) => {
  const states = site.states.map(({ id, name }) => ({ id, name }));
  const records: Records = { ...mapRecords(site), states };
  const names = (list: readonly { id: string; name: string }[]) =>
    Object.fromEntries(list.map(({ id, name }) => [id, name]));
  return {
    records,
    parameters: mapParameters({
      layers: Object.fromEntries(records.layers.map(({ id, label }) => [id, label])),
      states: names(states),
      facilities: names(site.assets),
    }),
  };
});

const inOrder = oncePer((site: Site) =>
  [...mapRecords(site).records].sort((a, b) => a.name.localeCompare(b.name, 'en')),
);

function load({ site, query }: Pick<PageRequest, 'site' | 'query'>): MapProps {
  const { records, parameters } = contentOf(site);
  const { values: read, notices } = readQuery(query, { ...parameters, view: viewParameter });
  const { view, ...rest } = read;
  const all = records.layers.map(({ id }) => id);
  // Every layer by name is the same as none of them.
  const values: MapValues = {
    ...rest,
    layers: rest.layers.length ? writeLayers(rest.layers, all) : [],
  };
  return view === 'list'
    ? { view, table: loadTable(site, values, notices) }
    : { view: 'map', notices, atlas: loadAtlas(site, values) };
}

// ---------- The map ----------

/** About the sizes of the map on a wide screen and on a phone, for the first drawing. */
const wide: Size = { width: 740, height: 690 };
const small: Size = { width: 378, height: 250 };

function loadAtlas(site: Site, values: MapValues): AtlasProps {
  const { records } = contentOf(site);
  const { layers, state, status, q, asset } = values;
  const filter = { layers, state, status, q };
  const listing = listRecords(records, filter);
  const chosen = asset ? findChosen(records.records, asset) : undefined;
  const isShown = listing.rows.some(({ id }) => id === asset);
  return {
    start: values,
    still: startMap(site, {
      label: 'Map of the facilities on record',
      ...firstView(site, values),
      widths: { small: small.width, wide: wide.width },
      ...(state ? { state } : {}),
      ...(asset && isShown ? { chosen: asset } : {}),
      ...(listing.found < listing.total ? { only: listing.rows.map(({ id }) => id) } : {}),
    }),
    layers: records.layers,
    states: records.states,
    listing: cut(listing),
    ...(chosen
      ? {
          chosen: {
            ...chosen,
            details: toRecordDetails(site.get('assets', asset), (id) => site.get('sources', id)),
          },
        }
      : {}),
  };
}

const cut = ({ rows, ...rest }: Listing): Listing => ({ rows: rows.slice(0, mostNames), ...rest });

/** What the map shows first, as src/web/components/map/drawing.tsx works it out as well. */
function firstView(
  site: Site,
  { at, asset, state }: MapValues,
): { show: ViewName | Box; onPhone: ViewName | Box } {
  const place = readPlace(at);
  if (place) return { show: boxOf(place, wide), onPhone: boxOf(place, small) };
  const record = site.find('assets', asset);
  if (record)
    return {
      show: boxOf(viewOfRecord(record, wide), wide),
      onPhone: boxOf(viewOfRecord(record, small), small),
    };
  if (state) return { show: stateBox(site, state), onPhone: stateBox(site, state) };
  return { show: 'nigeria', onPhone: 'coast' };
}

const boxOf = ({ x, y, scale }: View, { width, height }: Size): Box =>
  boxAround([x, y], width / scale, height / scale);

// ---------- The table ----------

function loadTable(site: Site, values: MapValues, notices: readonly QueryNotice[]): TableProps {
  const { records, parameters } = contentOf(site);
  const { layers, state, status, q } = values;
  const found = filterRecords(inOrder(site), { layers, state, status, q }, records);
  const labels = records.layers.filter(({ id }) => layers.includes(id)).map(({ label }) => label);
  const nameOfState = site.find('states', state)?.name;
  const several = layers.join();
  return {
    notices,
    q,
    longest: parameters.q.longest,
    layer: several,
    layers: [
      { value: '', label: 'All kinds' },
      ...(layers.length > 1 ? [{ value: several, label: formatList(labels, 'or') }] : []),
      ...records.layers.map(({ id, label }) => ({ value: id, label })),
    ],
    state,
    states: [
      { value: '', label: 'All states' },
      ...records.states.map(({ id, name }) => ({ value: id, label: name })),
    ],
    status,
    statuses: Object.entries(statuses).map(([value, label]) => ({ value, label })),
    rows: found
      .slice(0, mostRows)
      .map(({ id, name, geography, operator, status: own, ...rest }) => {
        const { statusAsOf, layer } = site.get('assets', id);
        return {
          id,
          name,
          geography,
          ...(operator ? { operator } : {}),
          status: own,
          precision: rest.precision,
          layer: records.layers.find((item) => item.id === layer) as Records['layers'][number],
          ...(statusAsOf ? { statusAsOf } : {}),
        };
      }),
    found: found.length,
    total: records.records.length,
    chosen: [
      ...(labels.length ? [formatList(labels, 'or')] : []),
      ...(nameOfState ? [nameOfState] : []),
      ...(status ? [statusNames[status]] : []),
    ],
    filters: writeQuery({ layers, state, status, q }, parameters),
  };
}

// ---------- The page ----------

function head(props: MapProps): { title: string; description: string } {
  if (props.view === 'list') {
    const { chosen, q, found, total } = props.table;
    const isWhole = found === total && !q && !chosen.length;
    return {
      title: isWhole
        ? 'List of petroleum facilities in Nigeria'
        : `Facilities: ${found} in the list`,
      description: `${countWords(found, total)} of the Nigerian oil and gas industry in a table: kind, place, operator and the status that public sources report.`,
    };
  }
  const { start, layers, states, listing, chosen } = props.atlas;
  const subject = {
    layers: layers.filter(({ id }) => start.layers.includes(id)).map(({ label }) => label),
    state: states.find(({ id }) => id === start.state)?.name,
    status: start.status,
    q: start.q,
  };
  return {
    title: titleOf(subject, chosen?.record.name),
    description: toDescription(
      chosen
        ? `${chosen.record.geography}. ${chosen.details.description}`
        : listing.found < listing.total
          ? `${describeSubject(subject)}: ${countWords(listing.found, listing.total)} on the map, each with its status, its operator and how exact its place is.`
          : `${countWords(listing.total)} of the Nigerian oil and gas industry on a map, from public sources: where they are, who runs them and how sure that is.`,
    ),
  };
}

export default {
  id: 'map',
  paths: ['/map'],
  nav: { order: 20, place: 'bar' },
  isWide: true,
  load,
  head,
  component: MapPage,
  prepare: (site) => void load({ site, query: new URLSearchParams() }),
  addresses: () => ['/map'],
  examples: ({ assets, layers, states }) => {
    const [asset] = assets;
    const state = states.find(({ id }) => assets.some((item) => item.states.includes(id)));
    return [
      '/map?view=list',
      `/map?view=list&layers=${layers[0]?.id}&status=operating&q=a`,
      `/map?asset=${asset?.id}`,
      `/map?state=${state?.id}`,
      `/map?layers=${layers[0]?.id},${layers[1]?.id}&status=operating&q=a`,
      '/map?at=6.4,4.8,300',
      '/map?q=zzzz',
    ];
  },
  search: (site) => entriesOf(site, 'map'),
} satisfies PageModule<MapProps>;
