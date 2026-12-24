import type { ComponentChildren } from 'preact';
import type { QueryNotice } from '../../lib/query.ts';
import { JumpLink } from '../link/site-link.tsx';

interface Props {
  /** True when the notice appears after something that the reader did. It is read out then. */
  live?: boolean;
  children: ComponentChildren;
}

/** Something that changes how the figures beside it are to be read. */
export const Notice = ({ live = false, children }: Props) => (
  <div class="notice" role={live ? 'status' : undefined}>
    {children}
  </div>
);

interface AddressNoticeProps {
  notices: readonly QueryNotice[];
  /** Where a field stands when the reader cannot see it from here, by the name of the parameter. */
  jumps?: Readonly<Record<string, { to: string; label: string }>>;
}

/**
 * What a link asked for that is not on record, and what the page shows instead. The sentences come
 * from readQuery() in src/web/lib/query.ts. Without any, the element is there for later and nothing
 * is shown. A sentence goes when the reader changes what it is about: src/web/lib/shown-address.ts
 * takes it away.
 */
export const AddressNotice = ({ notices, jumps = {} }: AddressNoticeProps) => (
  <div class="notice notice-address" role="status" data-notices>
    {notices.map(({ name, text }) => {
      const jump = Object.hasOwn(jumps, name) ? jumps[name] : undefined;
      return (
        <p data-notice-about={name} key={name}>
          {text}
          {jump && (
            <>
              {' '}
              <JumpLink to={jump.to}>{jump.label}</JumpLink>
            </>
          )}
        </p>
      );
    })}
  </div>
);
