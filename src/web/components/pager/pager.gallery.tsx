import type { GalleryEntry } from '../../gallery/entry.ts';
import { Pager } from './pager.tsx';

const before = { to: 'glossary/condensate', label: 'Condensate' };
const next = {
  to: 'glossary/crude-oil',
  label: 'A long title that needs two lines on a phone, and still stands beside the other one',
};

export default {
  title: 'Before and next',
  about: 'At the end of a page that is read in an order, such as a topic of the guide.',
  examples: [
    { name: 'In the middle', content: <Pager label="Example 1" before={before} next={next} /> },
    { name: 'On the first page', content: <Pager label="Example 2" next={next} /> },
    { name: 'On the last page', content: <Pager label="Example 3" before={before} /> },
  ],
} satisfies GalleryEntry;
