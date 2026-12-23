import type { Page } from '../../app/page.ts';
import { Overview } from './overview.tsx';

export default {
  id: 'overview',
  path: 'overview',
  title: 'Overview',
  icon: 'grid',
  group: 'intelligence',
  order: 1,
  component: Overview,
} satisfies Page;
