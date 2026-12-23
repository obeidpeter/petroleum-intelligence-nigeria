import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Boundaries, Dataset, Founders, Gis, Source } from '../shared/types.ts';
import { DataError } from './validate.ts';

export interface Data {
  dataset: Dataset;
  boundaries: Boundaries;
}

/** Reads the data files without checking their content. Call validate() on the result. */
export async function loadData(folder: string): Promise<Data> {
  const read = async <T>(file: string): Promise<T> => {
    const text = await readFile(join(folder, file), 'utf8');
    try {
      return JSON.parse(text) as T;
    } catch (error) {
      throw new DataError([`${file} is not valid JSON: ${(error as Error).message}`]);
    }
  };
  const [series, sources, founders, gis, boundaries] = await Promise.all([
    read<Omit<Dataset, 'sources' | 'founders' | 'gis'>>('series.json'),
    read<Record<string, Source>>('sources.json'),
    read<Founders>('founders.json'),
    read<Gis>('gis.json'),
    read<Boundaries>('nga-adm1-pilot.geojson'),
  ]);
  return { dataset: { ...series, sources, founders, gis }, boundaries };
}
