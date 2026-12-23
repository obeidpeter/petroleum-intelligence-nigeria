import type { LineNumber } from '../line-key/lines.ts';
import { LineKey } from '../line-key/line-key.tsx';
import type { Query } from '../../../shared/links.ts';
import { SiteLink } from '../link/site-link.tsx';

export interface Chip {
  id: string;
  label: string;
  /** The line of the measure in the chart. */
  line?: LineNumber;
  /** Where the page is without it, or what removes it in an island. */
  remove: { to: string; query?: Query } | (() => void);
}

/** What is chosen now, each with a way to take it out. */
export const Chips = ({ label, chips }: { label: string; chips: readonly Chip[] }) => (
  <ul class="chips" role="list" aria-label={label}>
    {chips.map(({ id, label: text, line, remove }) => {
      const name = `Remove ${text}`;
      const cross = (
        <svg viewBox="0 0 12 12" aria-hidden="true">
          <path d="M2 2L10 10M10 2L2 10" />
        </svg>
      );
      return (
        <li class="chips-item" key={id}>
          <span>
            {line && <LineKey line={line} />}
            {text}
          </span>
          {typeof remove === 'function' ? (
            <button type="button" class="chips-remove" aria-label={name} onClick={remove}>
              {cross}
            </button>
          ) : (
            <SiteLink {...remove} class="chips-remove" aria-label={name}>
              {cross}
            </SiteLink>
          )}
        </li>
      );
    })}
  </ul>
);
