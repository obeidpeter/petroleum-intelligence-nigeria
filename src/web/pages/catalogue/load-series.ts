import { describeOpposed, opposedYears, yearsWithTwoFigures } from '../../../shared/averages.ts';
import { describeAbsence, statusWords, type CoveredMonth } from '../../../shared/coverage.ts';
import {
  formatChange,
  formatNumber,
  formatPercentChange,
  formatQuantity,
} from '../../../shared/format.ts';
import { describeFreshness } from '../../../shared/freshness.ts';
import {
  inputsOf,
  withoutNoise,
  type Formula,
  type MonthStatus,
} from '../../../shared/measures.ts';
import { originOfDerived, originOfSeries, type Origin } from '../../../shared/origins.ts';
import { formatPeriod, formatPeriods, formatPeriodSpan } from '../../../shared/periods.ts';
import { hasFigure, shownMeasures, type ShownMeasure } from '../../../shared/shown.ts';
import { describeCourse, summarise, type MonthNote } from '../../../shared/summary.ts';
import { spellOutUnit } from '../../../shared/units.ts';
import { explainPrinted, explainUnit } from '../../../shared/words.ts';
import type { ChartIslandProps } from '../../components/chart/chart.island.tsx';
import { chartProps } from '../../components/chart/chart-props.ts';
import { newestFirst, publisherFile } from '../../components/publisher-files/files.ts';
import type { CitedSource } from '../../components/source/source.tsx';
import { citedSource, readOn } from '../../lib/cites.ts';
import type { PageRequest } from '../../lib/page.ts';
import { reconciledFigures, type Pair, type Reconciled } from '../../lib/reconciled.ts';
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
  /** The years for which an annual report has another figure than the months, the newest first. */
  wholeYears?: WholeYearsProps;
  /** The other official figures for the months of a year, when a table on record has them. */
  reconciled?: ReconciledProps;
  /** What is said about single months, except what the table above says already. */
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

/** What the months of a year give, and what the publisher prints for the year in a later report. */
export interface WholeYearsProps {
  unit: string;
  rows: WholeYear[];
  /** Where the two do not even go the same way. */
  opposed: string[];
}

export interface WholeYear {
  year: number;
  /** The total stands below an average that is worked out from it. */
  months: { figure: string; total?: string; covered: readonly CoveredMonth[] };
  report: { figure: string; total?: string; cites: readonly CitedSource[] };
  /** The report less the months. Left out when a month of the year has no figure. */
  difference?: string;
}

/** Figures as they were published month by month, and as a later report has them. */
export interface ReconciledProps {
  table: { id: string; title: string };
  /** The report, and the months for which it has figures. */
  report: string;
  span: string;
  unit: string;
  /** The measures of the columns: this one, and one that its notes name. */
  names: string[];
  /** A row for each month, then one for the whole year. */
  rows: ReconciledRow[];
}

export interface ReconciledRow {
  when: string;
  isYear: boolean;
  /** For each measure the figure of this site and the other one, as text. */
  pairs: { here?: string; after?: string }[];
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
  const { id, shortName: name, partOf } = series;
  const origin = originOfSeries(site, series);
  const text = textOf(site, series, { name, shortName: name }, origin);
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
  const { id, name, group, description, formula } = measure;
  const origin = originOfDerived(site, id);
  const [from, other] = relatedTo(site, inputsOf(formula)) as [Related, Related];
  const [source = ''] = origin.sources;
  const text = textOf(
    site,
    { id, group, description, source, partOf: from.id },
    { name, shortName: name },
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
  const { newest, freshness } = summary;
  const reconciled = reconciledFigures(site).get(id);
  const told = new Set(reconciled?.told);
  const notes = summary.notes.flatMap((note) => {
    const periods =
      note.kind === 'note' ? note.periods.filter((own) => !told.has(own)) : note.periods;
    return periods.length ? [{ ...note, periods }] : [];
  });
  const months = measure.months.map(({ period, status }) => ({ period, status }));
  const withFigures = measure.months.filter(hasFigure);
  const [first, last] = [measure.months[0]?.period, measure.months.at(-1)?.period];
  const span =
    first && last ? formatPeriodSpan(withFigures[0]?.period ?? first, newest?.period ?? last) : '';
  const { unit, digits, published } = measure;
  const wholeYears = wholeYearsOf(site, measure);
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
    chart: {
      ...chartProps(site, {
        ...{ id: 'figures', measures: [id], explore: true },
        sentence: describeCourse(summary),
      }),
      openedOn: today,
    },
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
    ...(wholeYears.rows.length ? { wholeYears } : {}),
    ...(reconciled ? { reconciled: toReconciled(name, reconciled) } : {}),
    notes: rowsOf(measure, notes, 'note'),
    revisions: rowsOf(measure, notes, 'revision'),
    noteUnit: (published ?? measure).unit,
    citation: citationOf({ site, today }, origin, span ? `${name}, ${span}` : name),
  };
}

function wholeYearsOf(site: Site, measure: ShownMeasure): WholeYearsProps {
  const { unit, digits, published } = measure;
  /** With the decimals that a report prints, which can be fewer than those of the months. */
  const totalOf = (total: number | undefined, most = published?.digits ?? 0) =>
    published && total !== undefined ? { total: formatQuantity(total, published.unit, most) } : {};
  const decimalsOf = (value = 0) => String(value).split('.')[1]?.length ?? 0;
  const rows = yearsWithTwoFigures(measure).map(({ year, months, report }): WholeYear => {
    const by = withoutNoise(report.value - months.value);
    return {
      year,
      months: {
        figure: formatNumber(months.value, digits),
        ...totalOf(months.total?.value),
        covered: months.months.map(({ period, status }) => ({ period, status })),
      },
      report: {
        figure: formatNumber(report.value, digits),
        ...totalOf(report.published, decimalsOf(report.published)),
        cites: report.cites.map((cite) => citedSource(site, cite)),
      },
      ...(months.isWhole
        ? {
            difference:
              unit === '%'
                ? `${formatChange(by, digits)} percentage points`
                : formatPercentChange((by / months.value) * 100),
          }
        : {}),
    };
  });
  return { unit, rows, opposed: opposedYears(measure).map(describeOpposed) };
}

function toReconciled(name: string, figures: Reconciled): ReconciledProps {
  const { table, report, unit, digits, months, years, beside } = figures;
  const toPair = (pair: Pair | undefined) => ({
    ...(typeof pair?.here === 'number' ? { here: formatNumber(pair.here, digits) } : {}),
    ...(typeof pair?.after === 'number' ? { after: formatNumber(pair.after, digits) } : {}),
  });
  const periods = [...months.keys()];
  return {
    ...{ table, report, unit },
    span: formatPeriodSpan(periods[0] ?? '', periods.at(-1) ?? ''),
    names: [name, ...(beside ? [beside.name] : [])],
    rows: [
      ...periods.map((period) => ({
        when: formatPeriod(period, 'short'),
        isYear: false,
        pairs: [months.get(period), ...(beside ? [beside.months.get(period)] : [])].map(toPair),
      })),
      ...[...years.keys()].map((year) => ({
        when: `Year ${year}`,
        isYear: true,
        pairs: [years.get(year), ...(beside ? [beside.years.get(year)] : [])].map(toPair),
      })),
    ],
  };
}

/** "Bscf/d is …", and the volume that stands behind the newest daily average. */
function describeUnits(measure: ShownMeasure): string[] {
  const { published, printed, months } = measure;
  const newest = months.filter(hasFigure).at(-1);
  const explained = explainUnit(measure);
  return [
    ...(explained ? [explained] : []),
    ...(published && newest?.published !== undefined
      ? [
          `The publisher prints the volume: ${formatQuantity(newest.published, published.unit, published.digits)} (${spellOutUnit(published.unit)}) in ${formatPeriod(newest.period)}.`,
        ]
      : []),
    ...(printed ? [explainPrinted(measure) ?? ''] : []),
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
