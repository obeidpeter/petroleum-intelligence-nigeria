import type { Citation } from '../../../assistant/contract.ts';
import { formatDate, formatLocator } from '../../../shared/format.ts';
import { isId } from '../../../shared/ids.ts';
import { ExternalLink } from '../link/external-link.tsx';
import { SiteLink } from '../link/site-link.tsx';

/** So many sources, and places in one of them, stand there at once. */
const most = { sources: 3, places: 4 };

/** Where an answer comes from: each document, the place in it, and when it was read. */
export function AnswerSources({ citations }: { citations: readonly Citation[] }) {
  const count = citations.length > most.sources + 1 ? most.sources : citations.length;
  const list = (shown: readonly Citation[]) => (
    <ul class="answer-sources" role="list">
      {shown.map((citation) => (
        <li key={`${citation.id} ${citation.url}`}>
          <OneSource {...citation} />
        </li>
      ))}
    </ul>
  );
  return (
    <div>
      <h3 class="answer-label">{citations.length > 1 ? 'Sources' : 'Source'}</h3>
      {list(citations.slice(0, count))}
      {count < citations.length && (
        <details class="answer-rest">
          <summary>Show {citations.length - count} more sources</summary>
          {list(citations.slice(count))}
        </details>
      )}
    </div>
  );
}

function OneSource({ id, title, url, period, checkedOn, locators = [] }: Citation) {
  const places = locators.map(formatLocator);
  const count = places.length > most.places + 1 ? most.places : places.length;
  const about = [period.replace(/\.$/, ''), checkedOn && `Read on ${formatDate(checkedOn)}`]
    .filter(Boolean)
    .join('. ');
  return (
    <>
      <p class="answer-source">
        <ExternalLink href={url}>{title}</ExternalLink>
        {places.length > 0 && `, ${places.slice(0, count).join('; ')}`}
      </p>
      {count < places.length && (
        <details class="answer-rest">
          <summary>
            Show {places.length - count} more places<span class="sr"> in {title}</span>
          </summary>
          <p>{places.slice(count).join('; ')}</p>
        </details>
      )}
      <p class="quiet">
        {about}
        {isId(id) && (
          <>
            {about && '. '}
            <SiteLink class="answer-about" to={`sources/${id}`}>
              About this source<span class="sr">: {title}</span>
            </SiteLink>
          </>
        )}
      </p>
    </>
  );
}
