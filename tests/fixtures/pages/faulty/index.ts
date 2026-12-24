// A page that only test builds have. Its islands fail in the browser, each in its own way.
import type { PageModule } from '../../../../src/web/lib/page.ts';
import { FaultyPage } from './faulty.tsx';

export default {
  id: 'faulty',
  paths: ['/faulty'],
  load: () => ({}),
  head: () => ({
    title: 'Faulty islands for tests',
    description: 'A page that only test builds have, with parts that fail in the browser.',
  }),
  component: FaultyPage,
  addresses: () => ['/faulty'],
} satisfies PageModule<object>;
