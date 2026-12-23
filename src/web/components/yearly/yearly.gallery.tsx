import { shownMeasures } from '../../../shared/shown.ts';
import type { GalleryEntry } from '../../gallery/entry.ts';
import type { Site } from '../../lib/site.ts';
import { YearlyTable } from './yearly.tsx';

const measures = (site: Site, ids: readonly string[]) =>
  ids.flatMap((id) => shownMeasures(site).get(id) ?? []);

export default {
  title: 'Yearly averages',
  about:
    'Each cell names its own months and their status, because two measures of one year can end in different months. A year counts with all of its months on record.',
  wide: true,
  examples: [
    {
      name: 'Two measures, with the average of the months shown',
      content: (site) => (
        <YearlyTable
          measures={measures(site, ['combined', 'crude'])}
          from="2024-01"
          to="2026-11"
          caption="Yearly averages: oil and condensate, crude oil"
          withRange
        />
      ),
    },
    {
      name: 'Four units, volumes, and years without a figure',
      content: (site) => (
        <YearlyTable
          measures={measures(site, ['gas', 'petrol-supply', 'price-crude', 'rigs-active'])}
          from="2022-01"
          to="2026-11"
          caption="Yearly averages of four measures"
        />
      ),
    },
  ],
} satisfies GalleryEntry;
