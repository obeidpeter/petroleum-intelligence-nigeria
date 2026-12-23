import type { ComponentChildren } from 'preact';
import type { Query } from '../../../shared/links.ts';
import { SiteLink } from '../link/site-link.tsx';

interface Target {
  to: string;
  query?: Query;
}

interface LinkItem extends Target {
  label: ComponentChildren;
  /** What stands after the link: "federal fees are the same in every state". */
  note?: ComponentChildren;
}

/** Links to related pages. */
export const LinkList = ({
  links,
  columns = 1,
}: {
  links: readonly LinkItem[];
  /** Two for a long list of short names. Phones always have one. */
  columns?: 1 | 2;
}) => (
  <ul class={columns === 2 ? 'link-list link-list-two' : 'link-list'} role="list">
    {links.map(({ label, note, ...target }, index) => (
      // Two links can have one address, such as two dates on one page.
      <li key={index}>
        <SiteLink {...target}>{label}</SiteLink>
        {note && <>: {note}</>}
      </li>
    ))}
  </ul>
);

interface NextStep extends Target {
  /** What the reader wants to do: "Check, compare or cite a figure". */
  label: string;
  /** What is there, unless the label says it all. */
  note?: string;
}

/** The few places to go from here, each with a line about it. */
export const NextSteps = ({ steps }: { steps: readonly NextStep[] }) => (
  <ul class="link-list-steps" role="list">
    {steps.map(({ label, note, ...target }, index) => (
      <li key={index}>
        <SiteLink {...target}>
          <b>{label}</b>
          {note && <small>{note}</small>}
        </SiteLink>
      </li>
    ))}
  </ul>
);
