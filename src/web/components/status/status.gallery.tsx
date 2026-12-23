import type { GalleryEntry } from '../../gallery/gallery.tsx';
import { oil, rigs } from '../../gallery/examples.ts';
import { LineLegend, LineKey } from '../line-key/line-key.tsx';
import type { LineNumber } from '../line-key/lines.ts';
import { CertaintyWord, StatusSummary, StatusWord } from './status.tsx';

const statuses = ['reported', 'provisional', 'revised', 'missing', 'not_yet_published'] as const;

export default {
  title: 'Status and lines',
  about:
    'A mark and its word, always both. A month that the publisher printed without a figure is not the same as one that is not published yet.',
  examples: [
    {
      name: 'The five statuses',
      content: (
        <p class="gallery-marks">
          {statuses.map((status) => (
            <StatusWord status={status} key={status} />
          ))}
        </p>
      ),
    },
    {
      name: 'Dates',
      content: (
        <p class="gallery-marks">
          <CertaintyWord certainty="confirmed" />
          <CertaintyWord certainty="expected" />
        </p>
      ),
    },
    {
      name: 'The months of one measure',
      content: (
        <p>
          <StatusSummary months={oil} />
        </p>
      ),
    },
    {
      name: 'With a gap',
      content: (
        <p>
          <StatusSummary months={rigs} />
        </p>
      ),
    },
    { name: 'The forms of a line', content: <LineLegend /> },
    {
      name: 'The six lines',
      content: (
        <p class="gallery-marks">
          {([1, 2, 3, 4, 5, 6] as LineNumber[]).map((line) => (
            <span key={line}>
              <LineKey line={line} />
              Line {line}
            </span>
          ))}
        </p>
      ),
    },
  ],
} satisfies GalleryEntry;
