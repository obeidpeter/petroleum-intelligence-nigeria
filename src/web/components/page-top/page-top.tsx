import type { ComponentChildren } from 'preact';
import { isPageName, type Query } from '../../../shared/links.ts';
import { pageLabels } from '../../lib/labels.ts';
import { SiteLink } from '../link/site-link.tsx';

export interface Place {
  /** Left out for one of the pages in src/web/lib/labels.ts, which then has its short name. */
  label?: string;
  to: string;
  query?: Query;
}

/** Where the page stands: the pages above it as links, then the page itself. */
export const PlacePath = ({ above, here }: { above: readonly Place[]; here: string }) => (
  <nav aria-label="Place">
    <ol class="page-top-place" role="list">
      {above.map(({ label, to, query }) => (
        <li key={to}>
          <SiteLink to={to} {...(query ? { query } : {})}>
            {label ?? (isPageName(to) ? pageLabels[to].short : to)}
          </SiteLink>
        </li>
      ))}
      <li>
        <span aria-current="page">{here}</span>
      </li>
    </ol>
  </nav>
);

interface Props {
  /** States the finding or names the thing. */
  title: ComponentChildren;
  /** The pages above this one, and the short name of this one. */
  place?: { above: readonly Place[]; here: string };
  /** Three lines at most. */
  lede?: ComponentChildren;
  /** For the start page, whose title is its most important figure. */
  large?: boolean;
  /** What stands in the margin, and what it is for screen readers. */
  side?: { label: string; content: ComponentChildren };
  children?: ComponentChildren;
}

/** The start of every page, with its only h1. */
export const PageTop = ({ title, place, lede, large, side, children }: Props) => (
  <div class="row top">
    <div class="body flow">
      {place && <PlacePath {...place} />}
      <h1 class={large ? 'page-top-large' : undefined}>{title}</h1>
      {lede && <p class="lede">{lede}</p>}
      {children}
    </div>
    {side && (
      <aside class="side" aria-label={side.label}>
        {side.content}
      </aside>
    )}
  </div>
);
