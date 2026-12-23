import type { Page } from '../../app/page.ts';
import { Assistant } from './assistant.tsx';

export default {
  id: 'assistant',
  path: 'assistant',
  title: 'Evidence assistant',
  icon: 'sparkle',
  group: 'intelligence',
  order: 3,
  component: Assistant,
} satisfies Page;
