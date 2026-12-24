import { layerSchema } from '../../src/data/schema.ts';
import type { DataFiles } from '../../src/data/validate.ts';
import { addMonths, periodRange } from '../../src/shared/periods.ts';
import type { Entity } from '../../src/shared/types.ts';
import { change } from './data.ts';

/** One more of everything that used to be counted, and a whole year before the first month. */
export function grow(files: DataFiles): void {
  const copy = <Content>(folder: string, isFit: (content: Content) => boolean): Content => {
    const [, content] =
      Object.entries(files).find(
        ([path, item]) => path.startsWith(`${folder}/`) && isFit(item as Content),
      ) ?? [];
    if (!content) throw new Error(`No record in ${folder} can be copied`);
    return structuredClone(content) as Content;
  };
  const newLayer = addLayer(files);
  files['assets/test-asset.json'] = {
    ...copy<Entity.Asset>('assets', () => true),
    id: 'test-asset',
    name: 'Test asset',
    aliases: [],
    ...(newLayer ? { layer: newLayer } : {}),
  };
  files['routes/test-route.json'] = {
    // The pages show the routes that have a total.
    ...copy<Entity.Route>('routes', (route) => route.startup !== undefined),
    id: 'test-route',
    name: 'Test route',
    aliases: [],
  };
  addYear(files);
}

/**
 * Adds twelve months before the first month of any series. The figures are zero, because zeros add
 * up in every balance, and no part is then larger than its whole, whatever month a series starts in.
 */
function addYear(files: DataFiles): void {
  const paths = Object.keys(files).filter((path) => path.startsWith('series/'));
  const [first = ''] = paths
    .flatMap((path) => (files[path] as Entity.Series).observations.map(({ period }) => period))
    .toSorted();
  const start = addMonths(first, -12);
  for (const path of paths)
    change<Entity.Series>(files, path, ({ observations }) => {
      const figure = observations.find(({ value }) => value !== null);
      const next = observations[0]?.period;
      if (!figure || !next) return;
      const { release } = figure;
      const earlier = periodRange(start, addMonths(next, -1)).map((period): Entity.Observation =>
        period < first
          ? { period, value: 0, status: 'reported', ...(release && { release }) }
          : { period, value: null, status: 'missing' },
      );
      // The step up from zero is a large one.
      figure.note ??= 'The first figure after a year of zeros.';
      observations.unshift(...earlier);
      if (release)
        change<Entity.Release>(files, `releases/${release}.json`, ({ covers }) => {
          if (covers.from > start) covers.from = start;
        });
    });
}

/** Adds a layer and returns its id, or nothing when every shape or group is taken. */
function addLayer(files: DataFiles): string | undefined {
  const layers = files['layers.json'] as Entity.Layer[];
  const shape = layerSchema.shape.shape.options.find((item) =>
    layers.every((layer) => layer.shape !== item),
  );
  const group = layerSchema.shape.group.options.find((item) =>
    layers.every((layer) => layer.group !== item),
  );
  if (!shape || !group) return undefined;
  layers.push({
    id: 'test-layer',
    label: 'Test layers',
    singular: 'Test layer',
    group,
    colour: '#010203',
    shape,
    order: 99,
  });
  return 'test-layer';
}
