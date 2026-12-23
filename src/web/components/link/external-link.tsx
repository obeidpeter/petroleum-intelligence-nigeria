import type { LinkLook } from './site-link.tsx';

/**
 * A link to another site. Every address that comes from the data goes through here. One that is
 * neither https nor a plain mail address is refused: the text is shown without a link.
 */
export function ExternalLink({ href, children, ...look }: LinkLook & { href: string }) {
  if (!isSafe(href)) return <>{children}</>;
  return (
    <a {...look} href={href}>
      {children}
    </a>
  );
}

function isSafe(address: string): boolean {
  if (/^mailto:[\w.+-]+@[\w-]+(\.[\w-]+)+$/.test(address)) return true;
  if (!/^https:\/\//i.test(address)) return false;
  try {
    // "https://regulator.example@other.example/" leads to other.example.
    return !new URL(address).username;
  } catch {
    return false;
  }
}
