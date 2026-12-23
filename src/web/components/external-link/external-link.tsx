import type { ComponentChildren } from 'preact';
import { httpsUrl } from '../../lib/links.ts';

/**
 * A link to another site, opened in a new tab. Every address that comes from data goes through
 * here. One that is not https is refused: the text is shown without a link.
 */
export function ExternalLink({ href, children }: { href: string; children: ComponentChildren }) {
  const url = httpsUrl(href);
  if (!url) return <>{children}</>;
  return (
    <a href={url} target="_blank" rel="noopener">
      {children}
    </a>
  );
}
