import type { ComponentChildren } from 'preact';
import type { Query } from '../../../shared/links.ts';
import { SiteLink } from '../link/site-link.tsx';

export interface GroupedItem {
  to: string;
  query?: Query;
  label: string;
  /** What is there, in a line or two below the name. */
  note?: ComponentChildren;
  /** True for the page that is open. */
  current?: boolean;
}

export interface Group {
  /** The id of its place on the page, so that links can lead to it. */
  id: string;
  title: string;
  items: readonly GroupedItem[];
}

interface Props {
  groups: readonly Group[];
  /** Names alone, in two columns where there is room: for finding the way from page to page. */
  brief?: boolean;
}

/** Many pages or records in groups that a reader recognises. The heading of the list is an h2. */
export const GroupedList = ({ groups, brief }: Props) => (
  <div class={brief ? 'grouped-list grouped-list-brief' : 'grouped-list'}>
    {groups.map(({ id, title, items }) => (
      // No landmark of its own, because a page can have ten of them. The heading names the list.
      <div class="grouped-list-group" id={id} key={id}>
        <h3 id={`${id}-title`}>{title}</h3>
        <ul role="list" aria-labelledby={`${id}-title`}>
          {items.map(({ label, note, current, ...target }) => (
            <li key={target.to}>
              <SiteLink {...target} aria-current={current ? 'page' : undefined}>
                {label}
              </SiteLink>
              {note && !brief && <p class="grouped-list-note">{note}</p>}
            </li>
          ))}
        </ul>
      </div>
    ))}
  </div>
);
