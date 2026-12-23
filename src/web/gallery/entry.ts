import type { ComponentChildren } from 'preact';

/**
 * What a file named <component>.gallery.tsx has as its default export: a component in every state.
 * Test builds show all of them at /gallery, for the people who build the site.
 */
export interface GalleryEntry {
  title: string;
  /** When to use it, and what to look at. */
  about: ComponentChildren;
  /** For a component that takes the whole width of a page. */
  wide?: boolean;
  examples: readonly { name: string; content: ComponentChildren }[];
}
