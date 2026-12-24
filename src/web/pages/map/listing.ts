// What the list, the legend and the summary show for the filters. The worker works it out for the
// first drawing and the browser for every one after it, both from the same records.
import type { MapLayer, MapRecord } from '../../../shared/map-records.ts';
import {
  isApproximate,
  shapeState,
  statusNames,
  type AssetStatus,
  type ShapeState,
} from '../../components/layer-shape/shapes.ts';
import { filterRecords, type MapFilter } from '../../components/map/filter.ts';
import { noLayer } from './parameters.ts';

/** What the filters look at. */
export interface Records {
  records: readonly MapRecord[];
  layers: readonly MapLayer[];
  states: readonly { id: string; name: string }[];
}

/** One line of the list. It is sent with the page, so it holds what is shown and no more. */
export type Row = Pick<MapRecord, 'id' | 'name' | 'layer' | 'status' | 'geography'> & {
  approximate?: true;
};

export interface Listing {
  /** By name. */
  rows: Row[];
  found: number;
  total: number;
  /** How many records of each layer fit the other filters. */
  layers: Record<string, number>;
  /** How many of the records in the list have each form on the map. */
  forms: Record<ShapeState | 'approximate' | 'lines', number>;
  /**
   * How many of each status fit the other filters, in the order from running to planned. Those
   * without a record are left out.
   */
  statuses: [status: AssetStatus, count: number][];
}

export const toRow = ({ id, name, layer, status, geography, precision }: MapRecord): Row => ({
  id,
  name,
  layer,
  status,
  geography,
  ...(isApproximate(precision) ? { approximate: true } : {}),
});

export function listRecords({ records, layers, states }: Records, filter: MapFilter): Listing {
  const words = { layers, states };
  const { layers: chosen, status, ...rest } = filter;
  const fitting = filterRecords(records, rest, words);
  const inAnyLayer = filterRecords(fitting, { status }, words);
  const ofAnyStatus = filterRecords(fitting, { layers: chosen }, words);
  const found = filterRecords(inAnyLayer, { layers: chosen }, words);
  const count = (list: readonly MapRecord[], fits: (record: MapRecord) => boolean) =>
    list.filter(fits).length;
  const ofForm = (form: ShapeState) => count(found, ({ status }) => shapeState(status) === form);
  return {
    rows: found.map(toRow).sort((a, b) => a.name.localeCompare(b.name, 'en')),
    found: found.length,
    total: records.length,
    layers: Object.fromEntries(
      layers.map(({ id }) => [id, count(inAnyLayer, ({ layer }) => layer === id)]),
    ),
    forms: {
      running: ofForm('running'),
      stopped: ofForm('stopped'),
      unknown: ofForm('unknown'),
      approximate: count(found, ({ precision }) => isApproximate(precision)),
      lines: count(found, ({ route }) => route !== undefined),
    },
    statuses: (Object.keys(statusNames) as AssetStatus[]).flatMap((each) => {
      const number = count(ofAnyStatus, (record) => record.status === each);
      return number ? [[each, number] as [AssetStatus, number]] : [];
    }),
  };
}

// ---------- The boxes of the layers ----------

/** The layers whose box is ticked. An empty list in the address means all of them. */
export const tickedLayers = (chosen: readonly string[], all: readonly string[]): string[] =>
  chosen.length ? all.filter((id) => chosen.includes(id)) : [...all];

/** The same for the address: nothing for all of them, and a word of its own for none. */
export function writeLayers(ticked: readonly string[], all: readonly string[]): string[] {
  const chosen = all.filter((id) => ticked.includes(id));
  if (chosen.length === all.length) return [];
  return chosen.length ? chosen : [noLayer];
}

// ---------- The facility that is chosen ----------

export interface Chosen {
  record: MapRecord;
  /** The others that have the very same point on record. */
  together: { id: string; name: string }[];
}

export function findChosen(records: readonly MapRecord[], id: string): Chosen | undefined {
  const record = records.find((item) => item.id === id);
  return (
    record && {
      record,
      together: records
        .filter(({ id: other, point }) => other !== id && String(point) === String(record.point))
        .map((other) => ({ id: other.id, name: other.name })),
    }
  );
}
