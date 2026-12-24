import { SiteLink } from '../link/site-link.tsx';

/** A piece of a text: words, or words that lead to a page of this site. */
export type TextPart = string | { text: string; to: string };

/** A text of the records with links in it, from linkTerms() in src/web/lib/term-links.ts. */
export const LinkedText = ({ parts }: { parts: readonly TextPart[] }) => (
  <>
    {parts.map((part) =>
      typeof part === 'string' ? (
        part
      ) : (
        <SiteLink to={part.to} key={part.to}>
          {part.text}
        </SiteLink>
      ),
    )}
  </>
);
