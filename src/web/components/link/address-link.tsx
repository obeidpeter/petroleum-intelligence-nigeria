import { ExternalLink } from './external-link.tsx';
import type { LinkLook } from './site-link.tsx';

/** Only for telling an address of this site from one that leads elsewhere. No request goes there. */
const here = 'https://this-site.invalid';

/**
 * A link whose address is finished, such as "/explore?s=crude" in an answer of the assistant. Pages
 * that write their own links use SiteLink. An address of neither this site nor https is refused:
 * the text is shown without a link.
 */
export function AddressLink({ href, children, ...look }: LinkLook & { href: string }) {
  if (!href.startsWith('/'))
    return (
      <ExternalLink {...look} href={href}>
        {children}
      </ExternalLink>
    );
  const path = pathOf(href);
  if (path === undefined) return <>{children}</>;
  return (
    <a {...look} href={path}>
      {children}
    </a>
  );
}

/** "//other.example" and "/\other.example" are addresses of another site. */
function pathOf(href: string): string | undefined {
  try {
    const { origin, pathname, search, hash } = new URL(href, here);
    return origin === here ? pathname + search + hash : undefined;
  } catch {
    return undefined;
  }
}
