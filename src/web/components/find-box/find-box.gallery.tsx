import type { GalleryEntry } from '../../gallery/entry.ts';
import { FindBox, FindHits } from './find-box.tsx';

const hits = [
  { name: 'Condensate', kind: 'Figure' },
  { name: 'Condensate', kind: 'Term' },
  { name: 'Condensate as a share of oil and condensate', kind: 'Figure' },
];

export default {
  title: 'Find box',
  about:
    'Suggestions come after two letters. The arrows choose, Enter opens, Escape closes. Enter without a choice leads to the search page.',
  examples: [
    {
      name: 'Empty, and with words',
      content: (
        <div class="flow gallery-narrow">
          <FindBox
            id="find-box-empty"
            label="Find a figure"
            placeholder="Figure, place or permit"
          />
          <FindBox
            id="find-box-filled"
            label="Find a place"
            placeholder="Figure, place or permit"
            value="port harcourt"
          />
        </div>
      ),
    },
    {
      name: 'With suggestions, the second one chosen',
      content: (
        <div class="gallery-hits">
          <FindHits id="find-box-chosen" hits={hits} chosen={1} />
        </div>
      ),
    },
    {
      name: 'With a spelling that was corrected',
      content: (
        <div class="gallery-hits">
          <FindHits
            id="find-box-read"
            hits={hits.slice(0, 2)}
            note="Suggestions for “condensate”"
          />
        </div>
      ),
    },
    {
      name: 'With nothing to suggest',
      content: (
        <div class="gallery-hits">
          <FindHits id="find-box-none" hits={[]} note="Nothing found for “kilishi” so far" />
        </div>
      ),
    },
  ],
} satisfies GalleryEntry;
