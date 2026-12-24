import type { ComponentChildren } from 'preact';

interface Props {
  id?: string;
  /** Says what is inside: "Table, files and citation". */
  summary: ComponentChildren;
  open?: boolean;
  /** Only phones can close it. Everywhere else the content always shows, so it has to start open. */
  phoneOnly?: boolean;
  /**
   * Starts closed on a phone and shows everywhere else. A browser that cannot show what is closed
   * keeps the title there as well.
   */
  phoneClosed?: boolean;
  children: ComponentChildren;
}

/** Something that many readers do not need, closed until they ask for it. It works without scripts. */
export const Fold = ({ id, summary, open, phoneOnly, phoneClosed, children }: Props) => (
  <details
    class={phoneOnly ? 'fold fold-phone' : phoneClosed ? 'fold fold-phone-closed' : 'fold'}
    id={id}
    open={open || phoneOnly}
  >
    <summary class="fold-summary">{summary}</summary>
    <div class="fold-content">{children}</div>
  </details>
);
