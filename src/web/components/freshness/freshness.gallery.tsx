import { freshnessOf } from '../../../shared/freshness.ts';
import type { GalleryEntry } from '../../gallery/gallery.tsx';
import { FreshnessStrip } from './freshness.tsx';

export default {
  title: 'Newest months',
  about: 'One cell for each publication. A next month that is due or late is named.',
  wide: true,
  examples: [
    {
      name: 'Five publications',
      content: (
        <FreshnessStrip
          items={[
            { name: 'Oil', period: '2026-11', status: 'provisional' },
            {
              name: 'Gas',
              period: '2026-08',
              status: 'provisional',
              freshness: freshnessOf('2026-08', 45, '2026-12-23'),
            },
            {
              name: 'Active rigs',
              period: '2026-10',
              status: 'reported',
              freshness: freshnessOf('2026-10', 20, '2026-12-23'),
            },
            { name: 'Fuel supply', period: '2026-11', status: 'provisional' },
            { name: 'Bonny Light price', period: '2026-11', status: 'reported' },
          ]}
        />
      ),
    },
    {
      name: 'Two publications',
      content: (
        <FreshnessStrip
          items={[
            { name: 'Oil', period: '2026-11', status: 'provisional' },
            { name: 'Gas', period: '2026-08', status: 'revised' },
          ]}
        />
      ),
    },
  ],
} satisfies GalleryEntry;
