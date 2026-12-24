import type { GalleryEntry } from '../../gallery/entry.ts';
import { MissingList } from './missing.tsx';

export default {
  title: 'What is not here',
  about:
    'Readers look for more than a page can show. Each subject has its reason in words, and the way to the closest there is.',
  examples: [
    {
      name: 'With one link, with several, and without any',
      content: (
        <MissingList
          items={[
            {
              subject: 'Forecasts',
              reason:
                'The site holds published figures for past months only. It makes no forecast.',
              links: [{ to: 'calendar', label: 'Dates of the next publications' }],
            },
            {
              subject: 'Crude oil exports',
              reason:
                'The site has no measured figure for crude oil exports. The Central Bank’s export column is production less a fixed amount every month, so it is not shown.',
              links: [
                { to: 'guide/methods-comparison', label: 'Why the column is left out' },
                { to: 'explore/crude', label: 'National crude oil production' },
              ],
            },
            {
              subject: 'Vacancies',
              reason: 'Each organisation announces them on its own website.',
              links: [],
            },
          ]}
        />
      ),
    },
  ],
} satisfies GalleryEntry;
