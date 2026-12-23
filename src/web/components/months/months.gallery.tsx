import type { GalleryEntry } from '../../gallery/gallery.tsx';
import { oil, petrolStock, rigs } from '../../gallery/examples.ts';
import { YearScale } from '../year-scale/year-scale.tsx';
import { MonthsLegend, MonthsStrip } from './months.tsx';

const calendar = { from: '2024-01', to: '2026-12' };
// Made for this sheet: one month of each status.
const mixed = [
  ...oil.slice(0, 20),
  { period: '2025-09', status: 'revised' as const },
  { period: '2025-10', status: 'missing' as const },
  { period: '2025-11', status: 'provisional' as const },
  { period: '2025-12', status: 'not_yet_published' as const },
];

export default {
  title: 'Months on record',
  about: 'One block for each month. Strips below each other share one calendar.',
  examples: [
    {
      name: 'Three measures and a mixed one',
      content: (
        <div class="flow gallery-strips">
          <YearScale {...calendar} />
          <MonthsStrip months={oil} {...calendar} />
          <MonthsStrip months={rigs} {...calendar} />
          <MonthsStrip months={petrolStock} {...calendar} />
          <MonthsStrip months={mixed} {...calendar} />
          <MonthsStrip months={[]} {...calendar} />
        </div>
      ),
    },
    {
      name: 'What the blocks mean',
      content: (
        <MonthsLegend
          statuses={['reported', 'provisional', 'revised', 'missing', 'not_yet_published']}
        />
      ),
    },
  ],
} satisfies GalleryEntry;
