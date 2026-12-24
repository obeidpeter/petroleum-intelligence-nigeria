// Turns what the search found into what the page shows: the results of each kind, with the newest
// figure of a measure and the mark of a place.
import { formatPeriodSpan } from '../../../shared/periods.ts';
import { hasFigure, shownMeasures, type ShownMeasure } from '../../../shared/shown.ts';
import type { MarkProps } from '../../components/layer-shape/layer-shape.tsx';
import { describeStatus, isApproximate, shapeState } from '../../components/layer-shape/shapes.ts';
import type { NewestFigure, ResultProps } from '../../components/search-results/search-results.tsx';
import type { SearchEntry } from '../../lib/page.ts';
import type { ResultKind } from '../../lib/result-kinds.ts';
import type { RecordOf, Site } from '../../lib/site.ts';
import { markWords } from '../../lib/words.ts';
import { beginning, countWanted, sentenceWith } from './excerpt.ts';

/** The id of the record that an entry leads to: "condensate" for "glossary/condensate". */
export const recordId = ({ to }: SearchEntry): string => to.split('/')[1] ?? '';

export const measureOf = (site: Site, entry: SearchEntry): ShownMeasure | undefined =>
  shownMeasures(site).get(recordId(entry));

/** The newest month with a figure. */
export function newestFigure({ months, unit, digits }: ShownMeasure): NewestFigure | undefined {
  const newest = months.filter(hasFigure).at(-1);
  return (
    newest && { value: newest.value, unit, digits, period: newest.period, status: newest.status }
  );
}

export function markOf(site: Site, asset: RecordOf<'assets'>): MarkProps {
  const { shape, group } = site.get('layers', asset.layer);
  return {
    shape,
    group,
    state: shapeState(asset.status),
    ...(isApproximate(asset.precision) ? { approximate: true } : {}),
  };
}

/** Kinds whose text says only what and where they are. It stands below the name in small letters. */
const brief: readonly ResultKind[] = ['Place', 'Source', 'Licensing block', 'Map layer', 'State'];

export function toResult(site: Site, entry: SearchEntry, wanted: readonly string[]): ResultProps {
  const { kind, name, aliases, to, query, text, more = [] } = entry;
  const isBrief = brief.includes(kind);
  const asset = kind === 'Place' ? site.get('assets', recordId(entry)) : undefined;
  // A mark says the status by its form alone, and nobody can search for a form.
  const about = asset ? `${text}. ${describeStatus(asset.status, asset.statusAsOf)}` : text;
  // A figure shows its newest value instead of its description.
  const shown = isBrief || kind === 'Figure' ? '' : beginning(text);

  // The reader sees why this is a result: from the name, from how the text begins, or from the
  // sentence with the words. Another name that fits is reason enough.
  const visible = [name, ...aliases, isBrief ? about : shown].join(' ');
  const missing = wanted.filter((word) => !countWanted(visible, [word]));
  const sentence = missing.length
    ? sentenceWith(isBrief ? more : [text, ...more], missing)
    : undefined;
  const words = sentence ?? shown;

  const measure = kind === 'Figure' ? measureOf(site, entry) : undefined;
  const figure = measure && newestFigure(measure);
  return {
    name,
    to,
    ...(query ? { query } : {}),
    ...(words ? { text: markWords(words, wanted) } : {}),
    ...(figure ? { figure: { ...figure, months: monthsOf(measure, figure.period) } } : {}),
    ...(isBrief ? { about } : {}),
    ...(asset ? { mark: markOf(site, asset) } : {}),
  };
}

const monthsOf = ({ months }: ShownMeasure, last: string): string =>
  formatPeriodSpan(months.find(hasFigure)?.period ?? last, last);
