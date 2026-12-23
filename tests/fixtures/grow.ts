import { layerSchema } from '../../src/data/schema.ts';
import type { DataFiles } from '../../src/data/validate.ts';
import { addMonths } from '../../src/shared/periods.ts';
import type { Entity } from '../../src/shared/types.ts';
import { change } from './data.ts';

/** One more of everything that used to be counted, and the whole year before the first month. */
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
  for (const path of Object.keys(files).filter((item) => item.startsWith('series/')))
    change<Entity.Series>(files, path, (series) => {
      const start = series.observations[0] as Entity.Observation;
      const earlier = Array.from({ length: 12 }, (_, index) => ({
        ...start,
        period: addMonths(start.period, index - 12),
      }));
      series.observations.unshift(...earlier);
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
