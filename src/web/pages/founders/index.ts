import type { Page } from '../../app/page.ts';
import { Founders } from './founders.tsx';

export default {
  id: 'founders',
  path: 'founders',
  title: 'Entrepreneur hub',
  icon: 'briefcase',
  group: 'enterprise',
  order: 1,
  component: Founders,
} satisfies Page;
