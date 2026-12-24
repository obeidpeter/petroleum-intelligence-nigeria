// Loads the two files behind every map, once for a page, however many maps it has.
import { useEffect, useState } from 'preact/hooks';
import {
  mapFiles,
  type MapGround,
  type MapRecord,
  type MapRecords,
} from '../../../shared/map-records.ts';
import { fetchJson } from '../../lib/fetch-json.ts';
import type { Placed } from './cluster.ts';
import { readGround, type Ground } from './ground.ts';
import { toPoint } from './view.ts';
import type { Names } from './words.ts';

/** Everything that a map draws from. */
export interface MapContent {
  ground: Ground;
  places: Placed[];
  layers: MapRecords['layers'];
  /** For the labels of the marks. */
  names: Names;
}

export const placeRecords = (records: readonly MapRecord[]): Placed[] =>
  records.map((record) => {
    const [x, y] = toPoint(record.point);
    return { record, x, y };
  });

export const toContent = (ground: MapGround, { layers, records }: MapRecords): MapContent => ({
  ground: readGround(ground),
  places: placeRecords(records),
  layers,
  names: { layers, states: new Map(ground.states.map(({ id, name }) => [id, name])) },
});

let loading: Promise<MapContent> | undefined;

function load(): Promise<MapContent> {
  loading ??= Promise.all([
    fetchJson<MapGround>(mapFiles.ground),
    fetchJson<MapRecords>(mapFiles.records),
  ]).then(
    ([ground, records]) => toContent(ground, records),
    (error: unknown) => {
      // The next attempt asks again.
      loading = undefined;
      throw error;
    },
  );
  return loading;
}

/** Most files are there sooner, and a message that comes and goes at once only disturbs. */
const patience = 400;

export type Loaded =
  /** As the worker wrote it. The files are asked for, and nothing says so yet. */
  | { state: 'written' }
  | { state: 'waiting' }
  | { state: 'ready'; content: MapContent }
  | { state: 'failed'; retry: () => void };

/**
 * The parts of the page whose attempt failed. A list beside a map needs the same files, so when one
 * of them tries again or has the files, all others do too.
 */
const stranded = new Set<() => void>();
const wakeAll = () => {
  for (const wake of [...stranded]) wake();
};

/** What a map draws from, for a part of the page that runs in the browser. */
export function useMapContent(): Loaded {
  const [loaded, setLoaded] = useState<Loaded>({ state: 'written' });
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    let isGone = false;
    const wake = () => setTurn((last) => last + 1);
    const waiting = setTimeout(() => setLoaded({ state: 'waiting' }), turn ? 0 : patience);
    load().then(
      (content) => {
        clearTimeout(waiting);
        if (!isGone) setLoaded({ state: 'ready', content });
        wakeAll();
      },
      () => {
        clearTimeout(waiting);
        if (isGone) return;
        stranded.add(wake);
        setLoaded({ state: 'failed', retry: wakeAll });
      },
    );
    return () => {
      isGone = true;
      stranded.delete(wake);
      clearTimeout(waiting);
    };
  }, [turn]);
  return loaded;
}
