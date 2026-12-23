import type { DataFiles } from '../../src/data/validate.ts';
import { addMonths } from '../../src/shared/periods.ts';
import type { Entity } from '../../src/shared/types.ts';
import { change } from './data.ts';

/** One more of everything that used to be counted, and the whole year before the first month. */
export function grow(files: DataFiles): void {
  const copy = <Content>(folder: string, edit: (content: Content) => void): Content => {
    const path = Object.keys(files).find((item) => item.startsWith(`${folder}/`)) ?? '';
    const content = structuredClone(files[path]) as Content;
    edit(content);
    return content;
  };
  change<Entity.Layer[]>(files, 'layers.json', (layers) =>
    layers.push({
      id: 'test-layer',
      label: 'Test layers',
      singular: 'Test layer',
      colour: '#010203',
      shape: 'cross',
      order: 99,
    }),
  );
  files['assets/test-asset.json'] = copy<Entity.Asset>('assets', (asset) => {
    Object.assign(asset, {
      id: 'test-asset',
      name: 'Test asset',
      aliases: [],
      layer: 'test-layer',
    });
  });
  files['routes/test-route.json'] = copy<Entity.Route>('routes', (route) => {
    Object.assign(route, { id: 'test-route', name: 'Test route', aliases: [] });
  });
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
