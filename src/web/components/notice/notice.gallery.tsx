import type { GalleryEntry } from '../../gallery/gallery.tsx';
import { AddressNotice, Notice } from './notice.tsx';

export default {
  title: 'Notices',
  about:
    'For what changes how the figures beside it are read, and for an address with a value that is not on record.',
  examples: [
    {
      name: 'A notice',
      content: (
        <Notice>
          <p>
            <b>The start date is not confirmed.</b> The amounts below are those of the new
            regulations. No public source says from when they apply.
          </p>
        </Notice>
      ),
    },
    {
      name: 'An address that asks for something else',
      content: (
        <AddressNotice
          notices={[
            'The link asked for January 2030. The records end in November 2026, so the chart starts in January 2024.',
            'The link asked for “prices”, which is not a measure on record. The other measures are shown.',
          ]}
        />
      ),
    },
  ],
} satisfies GalleryEntry;
