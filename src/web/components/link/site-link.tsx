import type { AnchorHTMLAttributes, ComponentChildren } from 'preact';
import { linkAddress, type Query } from '../../../shared/links.ts';

/** What every kind of link takes beside its target. */
export interface LinkLook {
  children: ComponentChildren;
  class?: string | undefined;
  id?: string | undefined;
  'aria-label'?: string | undefined;
  'aria-current'?: AnchorHTMLAttributes['aria-current'];
  'aria-describedby'?: string | undefined;
}

/**
 * A link to a page of this site: <SiteLink to="glossary/condensate">. It is the only way to write
 * one, so that src/shared/links.ts alone knows the addresses. `query` adds to what follows the "?",
 * as in <SiteLink to="explore" query={{ s: ['crude', 'gas'] }}>.
 */
export function SiteLink({ to, query, ...look }: LinkLook & { to: string; query?: Query }) {
  if (to.startsWith('https:')) throw new RangeError(`${to} is another site. Use ExternalLink.`);
  return <a {...look} href={linkAddress(to, query)} />;
}

/**
 * A link to a file of this site, such as /data/v1/series/gas.csv. With `download` the browser saves
 * it, under the name of the file.
 */
export function FileLink({
  href,
  download = false,
  ...look
}: LinkLook & { href: `/${string}`; download?: boolean }) {
  // "//other.example" is the address of another site.
  if (!/^\/[^/\\]/.test(href)) throw new RangeError(`${href} is not a file of this site`);
  return <a {...look} href={href} download={download} />;
}

/** A link to a place on the same page, by the id of the element. */
export function JumpLink({ to, ...look }: LinkLook & { to: string }) {
  return <a {...look} href={`#${to}`} />;
}
