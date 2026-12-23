import type { ComponentChildren } from 'preact';
import type { Query } from '../../../shared/links.ts';
import { LayerMark } from '../layer-shape/layer-shape.tsx';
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
}

/** One facility in a list: its mark, its name, and what it is in words. */
export const RecordEntry = ({
  name,
  to,
  query,
  layer: { shape, group, singular },
  status,
  detail,
  approximate,
  current,
}: RecordEntryProps) => (
  <li>
    <SiteLink
      class="record-entry"
      to={to}
      {...(query ? { query } : {})}
      aria-current={current ? 'true' : undefined}
    >
      <svg class="record-entry-mark" viewBox="-12 -12 24 24" aria-hidden="true">
        <LayerMark
          shape={shape}
          group={group}
          state={shapeState(status)}
          {...(approximate ? { approximate: true } : {})}
        />
      </svg>
      <span class="record-entry-name">{name}</span>
      <small>
        {[singular, statusNames[status], detail, approximate && 'Shown as an area']
          .filter(Boolean)
          .join('. ')}
      </small>
    </SiteLink>
  </li>
);

export const RecordList = ({ label, children }: { label: string; children: ComponentChildren }) => (
  <ul class="record-entry-list" role="list" aria-label={label}>
    {children}
  </ul>
);
