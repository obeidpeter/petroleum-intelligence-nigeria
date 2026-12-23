import type { GalleryEntry } from '../../gallery/gallery.tsx';
import { nuprcOil, oil } from '../../gallery/examples.ts';
import { SourceLink } from '../source/source.tsx';
import { StatusSummary } from '../status/status.tsx';
import { Facts, NotStated } from './facts.tsx';

export default {
  title: 'Facts',
  about: 'In the margin beside a figure, or across the wide column for a record.',
  examples: [
    {
      name: 'In the margin',
      content: (
        <div class="gallery-narrow side">
          <Facts
            facts={[
              { term: 'Status', value: <StatusSummary months={oil} /> },
              { term: 'Source', value: <SourceLink {...nuprcOil} /> },
              { term: 'Method', value: 'Daily averages as NUPRC states them.' },
            ]}
          />
        </div>
      ),
    },
    {
      name: 'Across, for a record',
      content: (
        <Facts
          across
          facts={[
            { term: 'Status', value: 'Operating' },
            { term: 'Operator', value: 'Star Deep Water Petroleum' },
            { term: 'Capacity', value: <NotStated /> },
            {
              term: 'Position',
              value: 'The area of the Agbami oil terminal, not the field itself',
            },
          ]}
        />
      ),
    },
  ],
} satisfies GalleryEntry;
