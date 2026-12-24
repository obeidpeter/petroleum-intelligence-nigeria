import type { ComponentChildren } from 'preact';

interface Props {
  /** Different for every section of the page. Links can lead to it. */
  id: string;
  title: ComponentChildren;
  /** For a section whose purpose is plain without a title. Screen readers still say it. */
  hideTitle?: boolean;
  /** A sentence or two below the title. */
  intro?: ComponentChildren;
  /**
   * What stands in the margin beside the work: only facts about it, such as status, source, method
   * and limits.
   */
  side?: ComponentChildren;
  /** What the margin holds, for screen readers. */
  sideLabel?: string;
  children: ComponentChildren;
}

/** A part of a page: the work in the wide column, and what belongs to it in the margin. */
export const Section = ({ id, title, hideTitle, intro, side, sideLabel, children }: Props) => (
  <section class="sec row" id={id} aria-labelledby={`${id}-title`}>
    <div class="body">
      <div class={hideTitle ? 'sr' : 'sec-head'}>
        <h2 id={`${id}-title`}>{title}</h2>
        {intro && <p>{intro}</p>}
      </div>
      {children}
    </div>
    {side && (
      <aside
        class="side"
        aria-label={
          sideLabel ??
          (typeof title === 'string' ? `${title}: notes and sources` : 'Notes and sources')
        }
      >
        {side}
      </aside>
    )}
  </section>
);
