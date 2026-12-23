import type { ComponentType } from 'preact';
import type { Dataset } from '../../shared/types.ts';
import type { IconName } from '../components/icon/icon.tsx';

/** The navigation groups, in order. `section` is the first half of the breadcrumb. */
export const navigationGroups = [
  { id: 'intelligence', label: 'Intelligence', section: 'Petroleum Intelligence' },
  { id: 'enterprise', label: 'Enterprise', section: 'Enterprise' },
  { id: 'reference', label: 'Reference', section: 'Reference' },
] as const;

export interface PageProps {
  dataset: Dataset;
  /** What follows the page in the address: "bonga" for #atlas/bonga. */
  detail: string | undefined;
}

/** The default export of src/web/pages/<id>/index.ts. */
export interface Page {
  /** The name of the folder. */
  id: string;
  /** The address: "atlas" for #atlas. */
  path: string;
  /** Shown in the navigation, the breadcrumb and the browser tab. */
  title: string;
  icon: IconName;
  group: (typeof navigationGroups)[number]['id'];
  /** The place within the group, lowest first. */
  order: number;
  /** Mounted again on every change of address, also from #atlas/bonga to #atlas/anoh. */
  component: ComponentType<PageProps>;
}
