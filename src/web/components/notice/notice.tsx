import type { ComponentChildren } from 'preact';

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

/**
 * What a link asked for that is not on record, and what the page shows instead. The sentences come
 * from readQuery() in src/web/lib/query.ts. Without any, nothing is shown.
 */
export const AddressNotice = ({ notices }: { notices: readonly string[] }) =>
  notices.length ? (
    <div class="notice notice-address" role="status">
      {notices.map((text) => (
        <p key={text}>{text}</p>
      ))}
    </div>
  ) : null;
