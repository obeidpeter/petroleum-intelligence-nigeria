import type { Query } from '../../../shared/links.ts';
import { SiteLink } from '../link/site-link.tsx';

export interface PagerTarget {
  to: string;
  query?: Query;
  label: string;
}

interface Props {
  /** What the pages are: "Topics of the guide". Screen readers say it. */
  label: string;
  /** Left out on the first page. */
  before?: PagerTarget | undefined;
  /** Left out on the last page. */
  next?: PagerTarget | undefined;
}

/** The pages before and after this one, for pages that are read in an order. */
export const Pager = ({ label, before, next }: Props) =>
  before || next ? (
    <nav class="pager" aria-label={label}>
      {before && <Step way="Before" {...before} />}
      {next && <Step way="Next" {...next} />}
    </nav>
  ) : null;

const Step = ({ way, label, ...target }: PagerTarget & { way: 'Before' | 'Next' }) => (
  <SiteLink class={way === 'Next' ? 'pager-step pager-next' : 'pager-step'} {...target}>
    <small>{way}</small>
    <span class="sr">: </span>
    <span class="pager-label">{label}</span>
  </SiteLink>
);
