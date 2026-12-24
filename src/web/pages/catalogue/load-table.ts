import { formatDate, formatList, formatNumber } from '../../../shared/format.ts';
import { seriesBehind } from '../../../shared/measures.ts';
import { originOfTable, type Origin } from '../../../shared/origins.ts';
import { formatPeriod, formatPeriodSpan, isPeriod } from '../../../shared/periods.ts';
import { shownMeasures } from '../../../shared/shown.ts';
import { spellOutUnit } from '../../../shared/units.ts';
import { newestFirst, publisherFile } from '../../components/publisher-files/files.ts';
import type { PageRequest } from '../../lib/page.ts';
import { seriesOfColumn } from '../../lib/reconciled.ts';
import type { RecordOf, Site } from '../../lib/site.ts';
import {
  citationOf,
  textOf,
  type DatasetFiles,
  type DatasetText,
  type NamedSources,
} from './dataset.ts';
import { downloadsOf, isLinkOnly } from './files.ts';

type Table = RecordOf<'tables'>;
type Column = Table['columns'][number];

export interface TableProps extends DatasetText, DatasetFiles {
  /** "January 2024 to October 2026", or "1 November 2026" for a table about one day. */
  time: string;
  /** What `time` is: the months that the table covers, or the day that it describes. */
  isOneDay: boolean;
  checkedOn: string;
  columns: { head: string; number: boolean }[];
  /** As they are shown. Null where the source gives no figure. */
  rows: (string | null)[][];
  /** What each short unit in the heads means. */
  units: string[];
  notes: string[];
  /** The series that columns of the table repeat. */
  repeats: { column: string; id: string; name: string }[];
}

/** The page of a table, or what may be said when its terms allow a link only. */
export function loadTable(request: PageRequest, table: Table): TableProps | DatasetText {
  const { site, fileSize } = request;
  const { id, title, shortTitle, covers, asOf, checkedOn, rows, notes } = table;
  const columns = table.columns.map((column) => {
    const series = column.series ?? seriesOfColumn(id, column.id);
    return series ? { ...column, series } : column;
  });
  const origin = originOfTable(site, { ...table, columns });
  const text = textOf(site, table, { name: title, shortName: shortTitle }, origin);
  if (isLinkOnly(site, origin.sources)) return text;

  const time = covers ? formatPeriodSpan(covers.from, covers.to) : asOf ? formatDate(asOf) : '';
  const writers = columns.map((column, at) =>
    writerFor(
      column,
      rows.map((row) => row[at]),
    ),
  );
  const units = new Set(columns.flatMap(({ unit }) => unit ?? []));
  return {
    ...text,
    // Each document, also two of one publisher, because each has columns of its own.
    sources: [...new Set([table.source, ...origin.sources])].map((source) => ({
      id: source,
      label: site.get('sources', source).shortLabel,
    })) as unknown as NamedSources,
    time,
    isOneDay: !covers,
    checkedOn,
    files: downloadsOf('tables', id, fileSize),
    columns: columns.map(({ label, unit, type }) => ({
      head: unit ? `${label}, ${unit}` : label,
      number: type === 'number' || type === 'share',
    })),
    rows: rows.map((row) => writers.map((write, at) => write(row[at] ?? null))),
    units: [...units].flatMap((unit) =>
      spellOutUnit(unit) === unit ? [] : `${unit} is ${spellOutUnit(unit)}.`,
    ),
    notes: [...notes],
    repeats: columns.flatMap(({ label, series }) =>
      series
        ? [{ column: label, id: series, name: shownMeasures(site).get(series)?.name ?? series }]
        : [],
    ),
    publisherFiles: filesOf(site, { ...table, columns }, origin),
    citation: citationOf(request, origin, `${title}, ${covers ? time : `as of ${time}`}`),
  };
}

/** The files of the publishers. When there are several, each says which columns come from it. */
function filesOf(site: Site, table: Table, { releases }: Origin) {
  const { columns, source } = table;
  const from = new Map<string, string[]>();
  for (const { label, series, type } of columns) {
    if (type !== 'number' && type !== 'share') continue;
    // A measure that the site works out has the files of the series behind it.
    const repeated = series ? seriesBehind(shownMeasures(site), series) : [];
    const own = originOfTable(site, {
      ...table,
      columns: repeated.map((id) => ({ ...(columns[0] as Column), series: id })),
    }).releases;
    for (const release of own)
      // The file of the table itself has the columns that repeat no series.
      if (!series === (release.source === source))
        from.set(release.id, [...(from.get(release.id) ?? []), `“${label}”`]);
  }
  return newestFirst(releases).map((release) => {
    const file = publisherFile(release);
    const labels = releases.length > 1 && from.size > 1 ? from.get(release.id) : undefined;
    return labels ? { ...file, months: `${file.months}: ${formatList(labels)}` } : file;
  });
}

type Value = Table['rows'][number][number];

/** Writes the values of a column with as many decimals as the most exact of them has. */
function writerFor({ type }: Column, values: readonly (Value | undefined)[]) {
  const digits = Math.max(
    0,
    ...values.map((value) =>
      typeof value === 'number' ? (String(value).split('.')[1]?.length ?? 0) : 0,
    ),
  );
  return (value: Value): string | null => {
    if (value === null) return null;
    if (typeof value === 'string')
      // A month and its year stay on one line.
      return isPeriod(value) ? formatPeriod(value).replace(' ', '\u00a0') : value;
    return type === 'year' ? String(value) : formatNumber(value, digits);
  };
}
