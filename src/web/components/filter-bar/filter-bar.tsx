import type { ComponentChildren } from 'preact';

/** Filters in one row, above what they change. Put them into a LiveForm for a list of records. */
export const FilterBar = ({ label, children }: { label: string; children: ComponentChildren }) => (
  <div class="filter-bar" role="group" aria-label={label}>
    {children}
  </div>
);

interface ItemProps {
  /**
   * How much of the row the field takes. "fit" is as wide as what it holds, "wide" takes what is
   * left, and two of "half" share a line on phones.
   */
  size?: 'normal' | 'half' | 'fit' | 'wide';
  children: ComponentChildren;
}

/** One field in a FilterBar or a LiveForm. */
export const FilterItem = ({ size = 'normal', children }: ItemProps) => (
  <div class={size === 'normal' ? 'filter-bar-item' : `filter-bar-item filter-bar-${size}`}>
    {children}
  </div>
);
