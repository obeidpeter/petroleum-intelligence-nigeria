import { SourceLink, type CitedSource } from '../source/source.tsx';

export interface CitedParagraph {
  text: string;
  /** What supports this paragraph. Empty for what the site says about itself. */
  sources: readonly CitedSource[];
}

/** Paragraphs to read, each with its sources beside it. Below it where there is less room. */
export const CitedText = ({ paragraphs }: { paragraphs: readonly CitedParagraph[] }) => (
  <>
    {paragraphs.map(({ text, sources }) => (
      <div class="cited-text" key={text}>
        <p>{text}</p>
        {sources.length > 0 && (
          <ul class="cited-text-sources" role="list" aria-label="Sources of this paragraph">
            {sources.map((source) => (
              <li key={`${source.url} ${source.locator}`}>
                <SourceLink {...source} />
              </li>
            ))}
          </ul>
        )}
      </div>
    ))}
  </>
);
