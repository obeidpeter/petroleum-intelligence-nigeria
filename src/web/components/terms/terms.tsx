import { ExternalLink } from '../link/external-link.tsx';
import { SiteLink } from '../link/site-link.tsx';

/** What the terms of one source, or of several with the same terms, allow. ruleOf() and rulesOf() make them. */
export interface SourceRule {
  /** Left out on the page about the source itself. */
  sources?: readonly { id: string; label: string }[];
  /** What this site does with it, in a few words: "Used with credit". */
  use: string;
  /** What the publisher says, or that nothing was found. */
  text: string;
  /** What follows from it, when `text` does not say so. */
  follows?: string;
  /** Where the terms can be read. */
  url?: string;
  /** What was done on which day: "read on 23 December 2026". Left out when there was nothing to do. */
  dated?: string;
}

/** What a reader may expect of figures and texts from these sources, and why. */
export const Terms = ({ rules }: { rules: readonly SourceRule[] }) => (
  <div>
    {rules.map(({ sources, use, text, follows, url, dated }, index) => (
      <div class="terms-rule" key={index}>
        <p>
          <b>{use}</b>
          {sources?.map(({ id, label }, at) => (
            <span key={id}>
              {at ? ', ' : ': '}
              <SiteLink to={`sources/${id}`}>{label}</SiteLink>
            </span>
          ))}
        </p>
        <p class="prose">
          {text} {follows}
        </p>
        {(url || dated) && (
          <p class="note quiet">
            {url ? <ExternalLink href={url}>Terms of the publisher</ExternalLink> : 'Terms'}
            {dated && `, ${dated}`}
          </p>
        )}
      </div>
    ))}
  </div>
);
