import { SiteLink } from '../link/site-link.tsx';

export interface MissingItem {
  /** What a reader looks for: "Output". */
  subject: string;
  /** Why it is not here, as the topics in data/topics/ say it. */
  reason: string;
  /** Where it is, or the closest there is. */
  links: readonly { to: string; label: string }[];
}

/**
 * What readers look for on a page and do not find, each with its reason and the way to the closest
 * there is. The section around it has the h2.
 */
export const MissingList = ({ items }: { items: readonly MissingItem[] }) => (
  <div class="missing">
    {items.map(({ subject, reason, links }) => (
      <div class="missing-item" key={subject}>
        <h3>{subject}</h3>
        <div>
          <p>{reason}</p>
          {links.length > 0 && (
            <ul role="list">
              {links.map(({ to, label }) => (
                <li key={to}>
                  <SiteLink to={to}>{label}</SiteLink>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    ))}
  </div>
);
