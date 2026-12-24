// A page that only test builds have: a sheet with every component in every state. Each component
// brings its own examples, in the file <component>.gallery.tsx beside it. `npm run gallery` serves
// the site with this page.
import components from '../../../../src/web/gallery/index.gen.ts';
import type { GalleryEntry } from '../../../../src/web/gallery/entry.ts';
import type { PageModule } from '../../../../src/web/lib/page.ts';
import { GalleryPage, type GalleryProps } from './gallery.tsx';

const entries = Object.entries(components as unknown as Record<string, GalleryEntry>).map(
  ([id, entry]) => ({ id, ...entry }),
);

export default {
  id: 'gallery',
  paths: ['/gallery'],
  load: ({ site }) => ({ site, entries }),
  head: () => ({
    title: 'Components and their states',
    description: 'A sheet that only test builds have, with every component in every state.',
  }),
  component: GalleryPage,
  addresses: () => ['/gallery'],
} satisfies PageModule<GalleryProps>;
