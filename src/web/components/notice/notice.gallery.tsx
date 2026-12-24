import type { GalleryEntry } from '../../gallery/entry.ts';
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
            {
              name: 'from',
              text: 'The link asks for January 2030 as the first month. The figures run from January 2024 to November 2026. The page uses November 2026.',
            },
            {
              name: 'tank',
              text: 'The link gives “big” as the tank size. It has to be a whole number from 1 to 500. The page uses 50.',
            },
          ]}
          jumps={{ tank: { to: 'main', label: 'Go to the calculator' } }}
        />
      ),
    },
  ],
} satisfies GalleryEntry;
