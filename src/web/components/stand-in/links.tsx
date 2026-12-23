// Stands in for components/link/ until the pages are joined with it. The names and the props are the
// same, so joining means changing the import. The addresses below are close enough to look at.
import type { AnchorHTMLAttributes, ComponentChildren } from 'preact';

export type Query = Readonly<Record<string, string | readonly string[]>>;

export interface LinkLook {
  children: ComponentChildren;
  class?: string | undefined;
  id?: string | undefined;
  'aria-label'?: string | undefined;
  'aria-current'?: AnchorHTMLAttributes['aria-current'];
  'aria-describedby'?: string | undefined;
}

const toQuery = (query: Query = {}) =>
  Object.entries(query)
    .map(([name, value]) => `${name}=${encodeURIComponent(String(value))}`)
    .join('&');

export function SiteLink({ to, query, ...look }: LinkLook & { to: string; query?: Query }) {
  const address = `${to === 'home' ? '/' : `/${to}`}${query ? `?${toQuery(query)}` : ''}`;
  // eslint-disable-next-line no-restricted-syntax -- it starts with a slash
  return <a {...look} href={address} />;
}

export function FileLink({
  href,
  download = false,
  ...look
}: LinkLook & { href: `/${string}`; download?: boolean }) {
  // eslint-disable-next-line no-restricted-syntax -- it starts with a slash
  return <a {...look} href={href} download={download} />;
}

export function ExternalLink({ href, children, ...look }: LinkLook & { href: string }) {
  if (!/^(https:\/\/|mailto:)/.test(href)) return <>{children}</>;
  return (
    // eslint-disable-next-line no-restricted-syntax -- checked above
    <a {...look} href={href}>
      {children}
    </a>
  );
}

/** Where a search form leads. Joined, this is linkAddress('search'). */
export const searchAddress = '/search';

/** A link to a place on the same page, by the id of the element. */
export const JumpLink = ({ to, ...look }: LinkLook & { to: string }) => (
  // eslint-disable-next-line no-restricted-syntax -- it starts with a hash sign
  <a {...look} href={`#${to}`} />
);
