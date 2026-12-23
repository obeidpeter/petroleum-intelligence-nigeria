import type { Page } from '../../app/page.ts';
import { Atlas } from './atlas.tsx';

export default {
  id: 'atlas',
  path: 'atlas',
  title: 'Infrastructure atlas',
  icon: 'map',
  group: 'intelligence',
  order: 2,
  component: Atlas,
} satisfies Page;
