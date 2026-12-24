// The newest national figures: the finding that heads the page, how fresh each publication is, and
// the row of each measure.
import { absencesOf, describeAbsence, statusMeanings } from '../../../shared/coverage.ts';
import { formatList, formatQuantity, formatShare } from '../../../shared/format.ts';
import type { MonthStatus } from '../../../shared/measures.ts';
import { formatPeriod, parsePeriod, periodRange, toPeriod } from '../../../shared/periods.ts';
import { shownMeasures, type FigureMonth, type ShownMeasure } from '../../../shared/shown.ts';
import { courseOf, summarise } from '../../../shared/summary.ts';
import { spellOutUnit } from '../../../shared/units.ts';
import {
  amountInWords,
  describeChange,
  explainUnit,
  nameInText,
  upperFirst,
} from '../../../shared/words.ts';
import type { FreshnessItem } from '../../components/freshness/freshness.tsx';
import type { KeyFigure } from '../../components/key-figures/key-figures.tsx';
import { lineOf } from '../../components/line-key/lines.ts';
import type { CitedSource } from '../../components/source/source.tsx';
import { citedSource, readOn } from '../../lib/cites.ts';
import type { Site } from '../../lib/site.ts';

/** The measure of the finding. The page cannot be without it. */
export const mainMeasure = 'combined';

/** Each publication by the measure that stands for it. */
const publications: readonly [name: string, measure: string][] = [
  ['Oil', mainMeasure],
  ['Gas', 'gas'],
  ['Active rigs', 'rigs-active'],
  ['Fuel supply', 'petrol-supply'],
  ['Bonny Light price', 'price-crude'],
];

/** The rows of the table, in this order. */
const inTable = [
  ...[mainMeasure, 'crude', 'gas', 'domestic', 'gas-flared', 'rigs-active'],
  ...['petrol-supply', 'petrol-stock-days', 'price-crude'],
];

/** The trend lines show the year of the newest figure and so many before it. */
const yearsBefore = 2;

export interface Finding {
  /** "Nigeria produced about 1.72 million barrels of oil and condensate a day in November 2026". */
  title: string;
  /** YYYY-MM. */
  period: string;
  /** "1,716.74 kb/d", and its unit in full. */
  figure: string;
  unit: string;
  /** "up 29.03 kb/d (1.7%) from October 2026", for each comparison that there is a figure for. */
  changes: string[];
  /** Other comparisons, and newer months without a usable figure, as sentences. */
  missing: string[];
  status: MonthStatus;
  /** What the status means, to follow a colon. */
  meaning: string;
  source: CitedSource;
}

export type FigureRow = Omit<KeyFigure, 'note' | 'source'> & { source: CitedSource };

/** Months without a figure, for all the measures that lack the same ones. */
export interface Gap {
  names: string;
  /** "November and December 2025 are not published yet." */
  text: string;
}

export interface NewestFigures {
  rows: FigureRow[];
  /** The calendar of the trend lines, from a January to a December. */
  from: string;
  to: string;
  /** What each short unit means, as sentences. The one in the finding is explained there. */
  units: string[];
  gaps: Gap[];
  /** "7.5%": the part of all gas that was flared in the newest month. */
  flaredShare?: string;
}

/** Those of these measures that are on record. */
export const measuresOf = (site: Site, ids: readonly string[]): ShownMeasure[] =>
  ids.flatMap((id) => shownMeasures(site).get(id) ?? []);

const sourceOf = (site: Site, { sources }: ShownMeasure, month?: FigureMonth): CitedSource =>
  citedSource(site, { source: month?.sources[0] ?? sources[0] ?? '' });

const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

/** The months that came out after the newest figure, without one that can be used. */
const leftOutAfter = ({ months }: ShownMeasure, newest: string): string[] =>
  months
    .filter(({ period, status }) => period > newest && status === 'missing')
    .map(({ period }) => period);

export function findingOf(site: Site, today: string): Finding {
  const measure = shownMeasures(site).get(mainMeasure);
  const summary = measure && summarise(measure, today);
  const newest = summary?.newest;
  if (!measure || !newest) throw new RangeError('There is no figure for oil and condensate');
  const { period, value, status } = newest;
  const comparisons = [summary.monthBefore, summary.yearBefore].flatMap((change) => change ?? []);
  const leftOut = leftOutAfter(measure, period);
  const amount = amountInWords(value, measure, { of: nameInText(measure), about: true });
  return {
    title: `Nigeria produced ${amount} in ${formatPeriod(period)}`,
    period,
    figure: formatQuantity(value, measure.unit, measure.digits),
    unit: spellOutUnit(measure.unit),
    changes: comparisons
      .filter(({ by }) => by !== null)
      .map((change) => describeChange(change, measure)),
    missing: [
      ...comparisons
        .filter(({ by }) => by === null)
        .map((change) => `There is ${describeChange(change, measure)}.`),
      ...(leftOut.length ? [describeAbsence({ reason: 'left-out', periods: leftOut })] : []),
    ],
    status,
    meaning: lowerFirst(statusMeanings[status]),
    source: sourceOf(site, measure, newest),
  };
}

/** The newest month of each publication, and what is known about when the next one comes. */
export const freshnessItems = (site: Site, today: string): FreshnessItem[] =>
  publications.flatMap(([name, id]) => {
    const measure = shownMeasures(site).get(id);
    const { newest, freshness } = measure ? summarise(measure, today) : {};
    if (!measure || !newest || !freshness) return [];
    const { period, status } = newest;
    return [
      {
        name,
        period,
        status,
        leftOut: leftOutAfter(measure, period),
        freshness,
        readOn: readOn(site, newest.sources),
      },
    ];
  });

export function newestFigures(site: Site, today: string): NewestFigures {
  const measures = measuresOf(site, inTable);
  const newest = new Map(measures.map((measure) => [measure.id, courseOf(measure).newest]));
  const year = Math.max(
    ...[...newest.values()].flatMap((month) => (month ? parsePeriod(month.period).year : [])),
  );
  const [from, to] = [toPeriod(year - yearsBefore, 1), toPeriod(year, 12)];
  const first = toPeriod(year - yearsBefore - 1, 1);
  const explained = measures.find(({ id }) => id === mainMeasure)?.unit;
  const flared = shownMeasures(site).get('gas-flared-share')?.months;
  const share = flared?.find(({ period }) => period === newest.get('gas-flared')?.period)?.value;
  return {
    ...{ from, to },
    rows: measures.map((measure) => ({
      id: measure.id,
      name: measure.shortName,
      link: { to: `explore/${measure.id}` },
      unit: measure.unit,
      digits: measure.digits,
      line: lineOf(measure.id),
      months: measure.months
        .filter(({ period }) => period >= first)
        .map(({ period, value, status }) => ({ period, value, status })),
      source: sourceOf(site, measure, newest.get(measure.id)),
    })),
    units: [
      ...new Set(
        measures
          .filter(({ unit }) => unit !== explained)
          .flatMap((measure) => explainUnit(measure) ?? []),
      ),
    ],
    gaps: gapsIn(measures, from, today),
    ...(typeof share === 'number' ? { flaredShare: formatShare(share) } : {}),
  };
}

/**
 * The breaks in the trend lines. What comes after the newest figure is said above the table, and a
 * line that starts later than the others shows it itself.
 */
function gapsIn(measures: readonly ShownMeasure[], from: string, today: string): Gap[] {
  const names = new Map<string, string[]>();
  for (const measure of measures) {
    const { newest } = courseOf(measure);
    if (!newest || newest.period < from) continue;
    for (const absence of absencesOf(measure.months, today, periodRange(from, newest.period))) {
      if (absence.reason === 'before') continue;
      const text = describeAbsence(absence);
      names.set(text, [...(names.get(text) ?? []), nameInText(measure)]);
    }
  }
  return [...names].map(([text, own]) => ({ names: upperFirst(formatList(own)), text }));
}
