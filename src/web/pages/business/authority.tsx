import { SiteLink } from '../../components/link/site-link.tsx';
import type { Authority } from '../../lib/authorities.ts';

/** The short name, which leads to the glossary, and the full name below it. */
export const AuthorityName = ({ name, full, to }: Authority) => (
  <>
    <b>{to ? <SiteLink to={to}>{name}</SiteLink> : name}</b>
    {full && <small class="business-full-name">{full}</small>}
  </>
);
