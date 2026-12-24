// What a map draws from, made from the records in data/ as the browser gets them.
import { join } from 'node:path';
import { root } from '../../../../../scripts/lib/bundle.ts';
import { siteData } from '../../../../../src/data/dataset.ts';
import { loadData } from '../../../../../src/data/load.ts';
import { toMapGround, toMapRecords } from '../../../../../src/shared/map-records.ts';
import type { Placed } from '../../../../../src/web/components/map/cluster.ts';
import { toContent } from '../../../../../src/web/components/map/files.ts';
import {
  viewBox,
  fit,
  largestScale,
  type Size,
} from '../../../../../src/web/components/map/view.ts';

export const site = siteData(await loadData(join(root, 'data')));
export const content = toContent(toMapGround(site.ground, site.states), toMapRecords(site));

/** Three more of each facility, a little further away each time. */
export const fourTimes: Placed[] = [0, 1, 2, 3].flatMap((turn) =>
  content.places.map(({ record, x, y }) => ({
    record: { ...record, id: turn ? `${record.id}-${turn}` : record.id },
    x: x + 0.07 * turn,
    y: y + 0.05 * turn,
  })),
);

export const sizes: Size[] = [
  { width: 260, height: 200 },
  { width: 350, height: 300 },
  { width: 760, height: 700 },
  { width: 1300, height: 590 },
];

/** From the whole country to the largest scale, in small steps. */
export function scalesFor(size: Size): number[] {
  const scales = [fit(viewBox('nigeria'), size).scale * 0.8];
  while ((scales.at(-1) as number) < largestScale)
    scales.push(Math.min((scales.at(-1) as number) * 1.35, largestScale));
  return scales;
}
