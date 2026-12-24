import { formatDate, formatLocator } from '../../../shared/format.ts';
import type { ReadAnswer } from './read.ts';
import { writeValue } from './values.ts';

/** A longer list helps nobody who pastes it, and the address leads to all of them. */
const most = { sources: 4, places: 3 };

/** What a reader pastes elsewhere: the question, the answer with its status, and the sources. */
export function citeAnswer(question: string, { title, blocks, citations }: ReadAnswer): string {
  const figures = blocks.filter((block) => block.type === 'stat');
  const [figure] = figures;
  // "Crude oil, November 2026: 1,522.42 kb/d" says nothing yet about how final that is.
  const status =
    figures.length === 1 &&
    figure?.status &&
    title.endsWith(writeValue(figure.value, figure.unit, figure.digits))
      ? `, ${figure.status.replace(/_/g, ' ')}`
      : '';
  const sources = citations
    .slice(0, most.sources)
    .map(({ title: name, url, checkedOn, locators }) => {
      const places = (locators ?? []).map(formatLocator);
      const rest = places.length - most.places;
      return [
        [name, ...places.slice(0, most.places)].join(', '),
        rest > 0 ? ` and ${rest} more ${rest > 1 ? 'places' : 'place'}` : '',
        url && `, ${url}`,
        checkedOn && ` (read on ${formatDate(checkedOn)})`,
      ].join('');
    });
  const others = citations.length - sources.length;
  if (others > 0) sources.push(`${others} more on the page of this answer`);
  return [
    `“${question}”`,
    end(title + status),
    ...(sources.length
      ? [`${sources.length > 1 ? 'Sources' : 'Source'}: ${sources.join('; ')}.`]
      : []),
    'Answered by Petroleum Intelligence Nigeria.',
  ].join(' ');
}

const end = (text: string) => (/[.!?]$/.test(text) ? text : `${text}.`);
