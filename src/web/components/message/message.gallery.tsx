import type { GalleryEntry } from '../../gallery/gallery.tsx';
import { LinkButton, TextButton } from '../button/button.tsx';
import { Empty, Failed, Waiting } from './message.tsx';

export default {
  title: 'Empty, waiting and failed',
  about:
    'Empty says what did not match, why, and one way out. Waiting keeps the height of what will come. Failed says what still works.',
  examples: [
    {
      name: 'Nothing found',
      content: (
        <Empty
          title="No facility matches"
          action={<LinkButton to="map">Clear the filters</LinkButton>}
        >
          <p>A public source may not describe it yet.</p>
        </Empty>
      ),
    },
    { name: 'Nothing found, without a way out', content: <Empty title="No changes yet" /> },
    { name: 'Waiting', content: <Waiting>Loading the map</Waiting> },
    { name: 'Waiting, one line', content: <Waiting height="line">Loading the table</Waiting> },
    {
      name: 'Failed',
      content: (
        <Failed
          title="The gas figures did not load."
          retry={<TextButton>Try again</TextButton>}
          live={false}
        >
          The rest of the page is complete.
        </Failed>
      ),
    },
  ],
} satisfies GalleryEntry;
