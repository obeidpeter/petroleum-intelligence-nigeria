import type { Page } from '../../app/page.ts';
import { Sources } from './sources.tsx';

export default {
  id: 'sources',
  path: 'sources',
  title: 'Sources & methods',
  icon: 'book',
  group: 'reference',
  order: 1,
  component: Sources,
} satisfies Page;
