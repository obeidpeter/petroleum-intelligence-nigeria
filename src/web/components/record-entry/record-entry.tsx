import type { ComponentChildren } from 'preact';
import type { Query } from '../../../shared/links.ts';
import { LayerMark, RepeatedMark, type MarkProps } from '../layer-shape/layer-shape.tsx';
import {
  shapeState,
  statusNames,
  type AssetStatus,
  type LayerGroup,
  type Shape,
} from '../layer-shape/shapes.ts';
import { SiteLink } from '../link/site-link.tsx';

export interface RecordEntryProps {
  name: string;
  /** Where the record opens. */
  to: string;
  query?: Query;
  layer: { shape: Shape; group: LayerGroup; singular: string };
  status: AssetStatus;
  /** Where it is, or who runs it. */
  detail?: string;
  approximate?: boolean;
  /** The record that is open now. */
  current?: boolean;
  /** The id of a MarkSheet with its mark, for a list of more than about fifty. */
  sheet?: string | undefined;
  /** For an island that opens the record itself, as in SiteLink. */
  onFollow?: (() => void) | undefined;
  /** What follows the link, such as a way to what it has opened. */
  after?: ComponentChildren;
}

/**
 * One facility in a list: its mark, its name, what the mark says in words, and where it is.
 */
export function RecordEntry({
  name,
  to,
  query,
  layer: { shape, group, singular },
  status,
  detail,
  approximate,
  current,
  sheet,
  onFollow,
  after,
}: RecordEntryProps) {
  const mark: MarkProps = {
    shape,
    group,
    state: shapeState(status),
    approximate: approximate ?? false,
  };
  return (
    <li>
      <SiteLink
        class="record-entry"
        to={to}
        {...(query ? { query } : {})}
        aria-current={current ? 'true' : undefined}
        onFollow={onFollow}
      >
        <svg class="record-entry-mark" viewBox="-12 -12 24 24" aria-hidden="true">
          {sheet ? <RepeatedMark sheet={sheet} {...mark} /> : <LayerMark {...mark} />}
        </svg>
        <span class="record-entry-name">{name}</span>
        <small>
          <span class="record-entry-form">
            {[singular, statusNames[status], ...(approximate ? ['Shown as an area'] : [])]
              .map((words) => `${words}. `)
              .join('')}
          </span>
          {detail}
        </small>
      </SiteLink>
      {after}
    </li>
  );
}

interface ListProps {
  label: string;
  /** On wide screens the legend of the map stands beside it, so the words of the marks are hidden. */
  besideLegend?: true;
  children: ComponentChildren;
}

export const RecordList = ({ label, besideLegend, children }: ListProps) => (
  <ul
    class={besideLegend ? 'record-entry-list record-entry-beside' : 'record-entry-list'}
    role="list"
    aria-label={label}
  >
    {children}
  </ul>
);
