import { shownMeasures } from '../../../shared/shown.ts';
import type { GalleryEntry } from '../../gallery/entry.ts';
import type { Site } from '../../lib/site.ts';
import { linesOf } from '../line-key/lines.ts';
import { Comparison } from './comparison.tsx';
import { compareMeasures } from './rows.ts';

const months = { month: '2025-12', against: '2024-12' };
const caption = 'December 2025 against the same month a year earlier, December 2024';
const measures = (site: Site, ids: readonly string[]) =>
  ids.flatMap((id) => shownMeasures(site).get(id) ?? []);
const today = '2026-12-23';

export default {
  title: 'Comparison of two months',
  about:
    'Some measures in one month and in another one, from compareMeasures(). Every figure has its status, and a volume that was turned into a daily average stands below it as published.',
  wide: true,
  examples: [
    {
      name: 'Several units, a volume and a month without a figure, with the lines of a chart',
      content: (site) => {
        const ids = ['combined', 'gas', 'gas-flared-share', 'rigs-active'];
        return (
          <Comparison
            {...{ ...months, caption }}
            rows={compareMeasures(measures(site, ids), { ...months, today })}
            lines={linesOf(ids)}
            showCaption
          />
        );
      },
    },
    {
      name: 'Shares only: the change has no percentage',
      content: (site) => (
        <Comparison
          {...{ ...months, caption }}
          rows={compareMeasures(measures(site, ['condensate-share', 'gas-flared-share']), {
            ...months,
            today,
          })}
        />
      ),
    },
    {
      name: 'One month, with nothing to compare it with',
      content: (site) => (
        <Comparison
          month="2024-01"
          caption="January 2024"
          rows={compareMeasures(measures(site, ['combined', 'crude']), {
            month: '2024-01',
            today,
          })}
        />
      ),
    },
  ],
} satisfies GalleryEntry;
