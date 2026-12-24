import { freshnessOf } from '../../../shared/freshness.ts';
import type { GalleryEntry } from '../../gallery/entry.ts';
import { FreshnessStrip } from './freshness.tsx';

const readOn = '2026-12-23';

export default {
  title: 'Newest months',
  about:
    'One cell for each publication. It names a next month that could be out by now, and a newer month without a usable figure.',
  wide: true,
  examples: [
    {
      name: 'Five publications',
      content: (
        <FreshnessStrip
          items={[
            { name: 'Oil', period: '2026-11', status: 'provisional', readOn },
            {
              name: 'Gas',
              period: '2026-08',
              status: 'provisional',
              freshness: freshnessOf('2026-08', { lookAfterDays: 14 }, '2026-12-23'),
              readOn,
            },
            {
              name: 'Active rigs',
              period: '2026-10',
              status: 'reported',
              freshness: freshnessOf('2026-10', { lagDays: 20 }, '2026-12-23'),
              readOn,
            },
            {
              name: 'Fuel supply',
              period: '2026-10',
              status: 'provisional',
              freshness: freshnessOf('2026-10', { lagDays: 5 }, '2026-12-23'),
              readOn,
            },
            { name: 'Bonny Light price', period: '2026-11', status: 'reported', readOn },
          ]}
        />
      ),
    },
    {
      name: 'A newer month came out without a usable figure',
      content: (
        <FreshnessStrip
          items={[
            {
              name: 'Oil',
              period: '2026-10',
              status: 'provisional',
              leftOut: ['2026-11'],
              freshness: freshnessOf('2026-11', { lagDays: 11 }, '2027-01-12'),
              readOn,
            },
            {
              name: 'Gas',
              period: '2026-08',
              status: 'provisional',
              leftOut: ['2026-09', '2026-10'],
              readOn,
            },
            { name: 'Bonny Light price', period: '2026-11', status: 'reported', readOn },
          ]}
        />
      ),
    },
    {
      name: 'Two publications',
      content: (
        <FreshnessStrip
          items={[
            { name: 'Oil', period: '2026-11', status: 'provisional', readOn },
            { name: 'Gas', period: '2026-08', status: 'revised', readOn },
          ]}
        />
      ),
    },
  ],
} satisfies GalleryEntry;
