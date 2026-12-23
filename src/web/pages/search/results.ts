// Turns what the search found into what the page shows: the results of each kind, with the newest
// figure of a measure and the mark of a place.
import { dailyAverage } from '../../../shared/units.ts';
import { latestPeriod } from '../../../shared/freshness.ts';
import { listMeasures, type Measure } from '../../../shared/measures.ts';
import { oncePer } from '../../../shared/once.ts';
import { formatPeriodSpan } from '../../../shared/periods.ts';
import type { SiteData } from '../../../shared/types.ts';
import type { MarkProps } from '../../components/layer-shape/layer-shape.tsx';
import { isApproximate, shapeState } from '../../components/layer-shape/shapes.ts';
import type { NewestFigure, ResultProps } from '../../components/search-results/search-results.tsx';
import type { SearchEntry } from '../../lib/page.ts';
import type { ResultKind } from '../../lib/result-kinds.ts';
import type { RecordOf, Site } from '../../lib/site.ts';
import { markWords } from '../../lib/words.ts';
import { beginning, countWanted, sentenceWith } from './excerpt.ts';

const measuresOf = oncePer(
  (data: SiteData) => new Map(listMeasures(data).map((measure) => [measure.id, measure])),
);

/** The id of the record that an entry leads to: "condensate" for "glossary/condensate". */
export const recordId = ({ to }: SearchEntry): string => to.split('/')[1] ?? '';

export const measureOf = (site: Site, entry: SearchEntry): Measure | undefined =>
  measuresOf(site).get(recordId(entry));

/** The newest month with a figure. A volume of a month is shown as a daily rate, as elsewhere. */
export function newestFigure({ months, unit, digits, display }: Measure): NewestFigure | undefined {
  const period = latestPeriod(months);
  const month = months.find((item) => item.period === period);
  if (!month || month.value === null) return undefined;
  const { value, status } = month;
  return display?.perDay
    ? {
        value: dailyAverage(value / display.divisor, month.period),
        unit: display.unit,
        digits: display.digits,
        period: month.period,
        status,
      }
    : { value, unit, digits, period: month.period, status };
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
  const { kind, name, aliases, to, query, place, text, more = [] } = entry;
  const isBrief = brief.includes(kind);
  // A figure shows its newest value instead of its description.
  const shown = isBrief || kind === 'Figure' ? '' : beginning(text);

  // The reader sees why this is a result: from the name, from how the text begins, or from the
  // sentence with the words. Another name that fits is reason enough.
  const visible = [name, ...aliases, isBrief ? text : shown].join(' ');
  const missing = wanted.filter((word) => !countWanted(visible, [word]));
  const sentence = missing.length
    ? sentenceWith(isBrief ? more : [text, ...more], missing)
    : undefined;
  const words = sentence ?? shown;

  const measure = kind === 'Figure' ? measureOf(site, entry) : undefined;
  const figure = measure && newestFigure(measure);
  const asset = kind === 'Place' ? site.get('assets', recordId(entry)) : undefined;
  return {
    name,
    to,
    ...(query ? { query } : {}),
    ...(place ? { place } : {}),
    ...(words ? { text: markWords(words, wanted) } : {}),
    ...(figure ? { figure: { ...figure, months: monthsOf(measure, figure.period) } } : {}),
    ...(isBrief ? { about: text } : {}),
    ...(asset ? { mark: markOf(site, asset) } : {}),
  };
}

const monthsOf = ({ months }: Measure, last: string): string =>
  formatPeriodSpan(months.find(({ value }) => value !== null)?.period ?? last, last);
