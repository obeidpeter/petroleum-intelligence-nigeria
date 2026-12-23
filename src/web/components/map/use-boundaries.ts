import { useEffect, useState } from 'preact/hooks';
import type { Boundaries } from '../../../shared/types.ts';
import { fetchJson } from '../../lib/fetch-json.ts';

// Kept for the whole visit, so the file is read once however many pages show the map.
let loaded: Boundaries | undefined;
let request: Promise<Boundaries> | undefined;

async function fetchBoundaries(): Promise<Boundaries> {
  const boundaries = await fetchJson<Boundaries>('/data/nigeria-adm1.geojson');
  if (!Array.isArray(boundaries.features)) throw new Error('The boundary file has another form');
  return boundaries;
}

async function load(): Promise<Boundaries> {
  request ??= fetchBoundaries();
  try {
    return (loaded = await request);
  } catch (error) {
    request = undefined;
    throw error;
  }
}

/** The state boundaries. After a failure they are requested again when `retry` changes. */
export function useBoundaries(retry?: unknown): Boundaries | 'loading' | 'failed' {
  const [boundaries, setBoundaries] = useState<Boundaries | 'loading' | 'failed'>(
    loaded ?? 'loading',
  );
  useEffect(() => {
    if (typeof boundaries === 'object') return;
    let wanted = true;
    setBoundaries('loading');
    load().then(
      (result) => wanted && setBoundaries(result),
      () => wanted && setBoundaries('failed'),
    );
    return () => {
      wanted = false;
    };
  }, [retry]);
  return boundaries;
}
