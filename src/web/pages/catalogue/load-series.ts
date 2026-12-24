import { describeAbsence, statusWords, type CoveredMonth } from '../../../shared/coverage.ts';
import { formatNumber, formatQuantity } from '../../../shared/format.ts';
import { describeFreshness } from '../../../shared/freshness.ts';
import { inputsOf, type Formula, type MonthStatus } from '../../../shared/measures.ts';
import { originOfDerived, originOfSeries, type Origin } from '../../../shared/origins.ts';
import { formatPeriod, formatPeriods, formatPeriodSpan } from '../../../shared/periods.ts';
import { hasFigure, shownMeasures, type ShownMeasure } from '../../../shared/shown.ts';
import { describeCourse, summarise, type MonthNote } from '../../../shared/summary.ts';
import { spellOutUnit } from '../../../shared/units.ts';
import { explainUnit } from '../../../shared/words.ts';
import type { ChartIslandProps } from '../../components/chart/chart.island.tsx';
import { chartProps } from '../../components/chart/chart-props.ts';
import { newestFirst, publisherFile } from '../../components/publisher-files/files.ts';
import { readOn } from '../../lib/cites.ts';
import type { PageRequest } from '../../lib/page.ts';
import type { RecordOf, Site } from '../../lib/site.ts';
import { calendarsFor, type Calendar } from './calendar.ts';
import { citationOf, textOf, type DatasetFiles, type DatasetText } from './dataset.ts';
import { downloadsOf, isLinkOnly } from './files.ts';
import type { DerivedMeasure } from './groups.ts';
import { sumsOf, type CheckedSum } from './sums.ts';

type Series = RecordOf<'series'>;

interface Related {
  id: string;
  name: string;
}

export interface SeriesProps extends DatasetText, DatasetFiles {
  /** Undefined when no month has a figure. */
  newest?: { value: number; unit: string; digits: number; status: MonthStatus; period: string };
  /** The documents that the newest figure comes from. */
  newestSources: { id: string; label: string }[];
  freshness?: string;
  /** What the short unit means, and what the publisher prints when the page shows something else. */
  units: string[];
  /** The unit in full, for the margin. */
  unit: string;
  span: string;
  /** How many months have a figure. */
  figures: number;
  chart: ChartIslandProps;
  /** The volumes of the publisher, for a measure that the page shows as a daily average. */
  volumes?: { unit: string; rows: Volume[] };
  months: readonly CoveredMonth[];
  calendars: Calendar[];
  /** Why months have no figure, a sentence for each reason. */
  absences: string[];
  total?: Related;
  parts: Related[];
  /** Only for a measure that the site works out: the two measures that the formula needs. */
  workedOut?: { kind: Formula['kind']; from: Related; other: Related };
  /** The measures that the site works out from this one. */
  derived: Related[];
  /** The tables that have this series in a column. */
  tables: Related[];
  notes: NoteRow[];
  revisions: NoteRow[];
  /** The unit of the figures in the two lists. */
  noteUnit: string;
  sums: CheckedSum[];
}

export interface Volume {
  period: string;
  /** Undefined when the month has no figure. The status says why. */
  volume?: string;
  status: MonthStatus;
}

export interface NoteRow {
  months: string;
  /** The figure that the publisher prints, or why there is none. */
  figure: string;
  /** For a phone, where no head names it. Left out when there is no figure. */
  unit?: string;
  text: string;
}

/** The page of a series, or what may be said when its terms allow a link only. */
export function loadSeries(request: PageRequest, series: Series): SeriesProps | DatasetText {
  const { site } = request;
  const { id, name, shortName, partOf } = series;
  const origin = originOfSeries(site, series);
  const text = textOf(site, series, { name, shortName }, origin);
  const measure = shownMeasures(site).get(id);
  if (!measure || isLinkOnly(site, origin.sources)) return text;
  return {
    ...text,
    ...figuresOf(request, measure, origin, 'series'),
    ...(partOf ? { total: relatedTo(site, [partOf])[0] as Related } : {}),
    parts: relatedTo(
      site,
      site.series.filter((other) => other.partOf === id).map((other) => other.id),
    ),
    tables: site.tables
      .filter(({ columns }) => columns.some((column) => column.series === id))
      .map((table) => ({ id: table.id, name: table.title })),
    sums: sumsOf(site, id),
    publisherFiles: filesOf(series, origin),
  };
}

/** The same for a measure that the site works out from two others. */
export function loadDerived(
  request: PageRequest,
  measure: DerivedMeasure,
): SeriesProps | DatasetText {
  const { site } = request;
  const { id, name, shortName, group, description, formula } = measure;
  const origin = originOfDerived(site, id);
  const [from, other] = relatedTo(site, inputsOf(formula)) as [Related, Related];
  const [source = ''] = origin.sources;
  const text = textOf(
    site,
    { id, group, description, source, partOf: from.id },
    { name, shortName },
    origin,
  );
  if (isLinkOnly(site, origin.sources)) return text;
  return {
    ...text,
    ...figuresOf(request, measure, origin, 'derived'),
    workedOut: { kind: formula.kind, from, other },
    ...{ parts: [], tables: [], sums: [], publisherFiles: [] },
  };
}

const relatedTo = (site: Site, ids: readonly string[]): Related[] =>
  ids.map((id) => ({ id, name: shownMeasures(site).get(id)?.name ?? id }));

/** What the figures give: the newest one, the chart, the months and the notes. */
function figuresOf(
  { site, today, fileSize }: PageRequest,
  measure: ShownMeasure,
  origin: Origin,
  folder: 'series' | 'derived',
) {
  const { id, name } = measure;
  const summary = summarise(measure, today);
  const { newest, freshness, notes } = summary;
  const months = measure.months.map(({ period, status }) => ({ period, status }));
  const withFigures = measure.months.filter(hasFigure);
  const [first, last] = [measure.months[0]?.period, measure.months.at(-1)?.period];
  const span =
    first && last ? formatPeriodSpan(withFigures[0]?.period ?? first, newest?.period ?? last) : '';
  const { unit, digits, published } = measure;
  return {
    ...(newest
      ? {
          newest: {
            value: newest.value,
            unit,
            digits,
            status: newest.status,
            period: newest.period,
          },
        }
      : {}),
    newestSources: (newest?.sources ?? []).map((source) => ({
      id: source,
      label: site.get('sources', source).shortLabel,
    })),
    ...(newest && freshness
      ? {
          freshness: describeFreshness(newest.period, freshness, readOn(site, newest.sources)),
        }
      : {}),
    units: describeUnits(measure),
    unit: spellOutUnit(unit),
    span,
    figures: withFigures.length,
    files: downloadsOf(folder, id, fileSize),
    chart: chartProps(site, {
      id: 'figures',
      measures: [id],
      sentence: describeCourse(summary),
      explore: true,
    }),
    ...(published ? { volumes: { unit: published.unit, rows: volumesOf(measure) } } : {}),
    months,
    calendars: first && last ? calendarsFor(first, last) : [],
    absences: summary.absences.map(describeAbsence),
    derived: relatedTo(
      site,
      [...shownMeasures(site).values()]
        .filter(({ formula }) => formula && inputsOf(formula).includes(id))
        .map((other) => other.id),
    ),
    notes: rowsOf(measure, notes, 'note'),
    revisions: rowsOf(measure, notes, 'revision'),
    noteUnit: (published ?? measure).unit,
    citation: citationOf(site, origin, span ? `${name}, ${span}` : name),
  };
}

/** "Bscf/d is …", and the volume that stands behind the newest daily average. */
function describeUnits(measure: ShownMeasure): string[] {
  const { published, months } = measure;
  const newest = months.filter(hasFigure).at(-1);
  const explained = explainUnit(measure);
  return [
    ...(explained ? [explained] : []),
    ...(published && newest?.published !== undefined
      ? [
          `The publisher prints the volume: ${formatQuantity(newest.published, published.unit, published.digits)} (${spellOutUnit(published.unit)}) in ${formatPeriod(newest.period)}.`,
        ]
      : []),
  ];
}

const volumesOf = ({ months, published }: ShownMeasure): Volume[] =>
  [...months].reverse().map(({ period, status, published: volume }) => ({
    period,
    status,
    ...(volume === undefined ? {} : { volume: formatNumber(volume, published?.digits) }),
  }));

/** The notes or the revisions, the newest first, each with the figure that stands now. */
function rowsOf(
  measure: ShownMeasure,
  notes: readonly MonthNote[],
  wanted: MonthNote['kind'],
): NoteRow[] {
  const { unit, digits } = measure.published ?? measure;
  const byPeriod = new Map(measure.months.map((month) => [month.period, month]));
  const figureOf = (period: string) => {
    const { value = null, published, status = 'missing' } = byPeriod.get(period) ?? {};
    return value === null ? statusWords[status] : formatNumber(published ?? value, digits);
  };
  const isFigure = (period: string) => typeof byPeriod.get(period)?.value === 'number';
  return notes
    .filter(({ kind }) => kind === wanted)
    .sort((a, b) => ((a.periods.at(-1) ?? '') < (b.periods.at(-1) ?? '') ? 1 : -1))
    .map(({ periods, text }) => ({
      months: formatPeriods(periods),
      figure: [...new Set(periods.map(figureOf))].join('; '),
      ...(periods.some(isFigure) ? { unit } : {}),
      text,
    }));
}

/** The files of the publisher, each with the months whose figures come from it. */
function filesOf({ observations }: Series, { releases }: Origin) {
  const months = new Map<string, string[]>();
  for (const { period, release, value } of observations)
    if (release && value !== null) months.set(release, [...(months.get(release) ?? []), period]);
  return newestFirst(releases).map((release) => publisherFile(release, months.get(release.id)));
}
