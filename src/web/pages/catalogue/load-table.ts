import { formatDate, formatList, formatNumber } from '../../../shared/format.ts';
import { filesOfColumn, originOfTable } from '../../../shared/origins.ts';
import { formatPeriod, formatPeriodSpan, isPeriod } from '../../../shared/periods.ts';
import { shownMeasures } from '../../../shared/shown.ts';
import { spellOutUnit } from '../../../shared/units.ts';
import { newestFirst, publisherFile } from '../../components/publisher-files/files.ts';
import type { PageRequest } from '../../lib/page.ts';
import { seriesOfColumn } from '../../lib/reconciled.ts';
import type { RecordOf, Site } from '../../lib/site.ts';
import { citationOf, textOf, type DatasetFiles, type DatasetText } from './dataset.ts';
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
  /** The total or the average of the rows. It is not among them. */
  last?: { kind: 'total' | 'year'; row: (string | null)[] };
  /** What each short unit in the heads means. */
  units: string[];
  notes: string[];
  /** The series that columns of the table repeat. */
  repeats: { column: string; id: string; name: string }[];
}

/** The page of a table, or what may be said when its terms allow a link only. */
export function loadTable(request: PageRequest, table: Table): TableProps | DatasetText {
  const { site, fileSize } = request;
  const { id, title, shortTitle, covers, asOf, checkedOn, columns, rows, lastRow, notes } = table;
  const origin = originOfTable(site, table);
  const text = textOf(site, table, { name: title, shortName: shortTitle }, origin);
  if (isLinkOnly(site, origin.sources)) return text;

  const time = covers ? formatPeriodSpan(covers.from, covers.to) : asOf ? formatDate(asOf) : '';
  const writers = columns.map((column, at) =>
    writerFor(
      column,
      rows.map((row) => row[at]),
    ),
  );
  const written = rows.map((row) => writers.map((write, at) => write(row[at] ?? null)));
  const units = new Set(columns.flatMap(({ unit }) => unit ?? []));
  const nameOf = (source: string) => ({
    id: source,
    label: site.get('sources', source).shortLabel,
  });
  const given = columnsByFile(site, table);
  return {
    ...text,
    // Each document, also two of one publisher, because each has columns of its own.
    sources: [
      nameOf(table.source),
      ...[...new Set(origin.sources)].filter((source) => source !== table.source).map(nameOf),
    ],
    time,
    isOneDay: !covers,
    checkedOn,
    files: downloadsOf('tables', id, fileSize),
    columns: columns.map(({ label, unit, type }) => ({
      head: unit ? `${label}, ${unit}` : label,
      number: type === 'number' || type === 'share',
    })),
    rows: lastRow ? written.slice(0, -1) : written,
    ...(lastRow && { last: { kind: lastRow, row: written.at(-1) ?? [] } }),
    units: [...units].flatMap((unit) =>
      spellOutUnit(unit) === unit ? [] : `${unit} is ${spellOutUnit(unit)}.`,
    ),
    notes: [...notes],
    repeats: columns.flatMap(({ id: column, label, series = seriesOfColumn(id, column) }) =>
      series
        ? [{ column: label, id: series, name: shownMeasures(site).get(series)?.name ?? series }]
        : [],
    ),
    publisherFiles: newestFirst(origin.releases).map((release) => {
      const file = publisherFile(release);
      const own = given.get(release.id);
      return own ? { ...file, note: [file.note, `${own}.`].filter(Boolean).join(' ') } : file;
    }),
    citation: citationOf(
      request,
      origin,
      `${title}, ${covers ? time : `as of ${time}`}`,
      new Map(origin.releases.map(({ id: file, source }) => [source, given.get(file) ?? ''])),
    ),
  };
}

/** Which columns each file gives, when they are not all from the same ones: 'Columns “A” and “B”'. */
function columnsByFile(site: Site, table: Table): ReadonlyMap<string, string> {
  const labels = new Map<string, string[]>();
  for (const column of table.columns.slice(1)) {
    // What the site works out from several documents is in none of them.
    if (column.releases && column.releases.length > 1) continue;
    for (const file of filesOfColumn(site, table, column))
      labels.set(file, [...(labels.get(file) ?? []), `“${column.label}”`]);
  }
  const given = [...labels].map(([file, own]): [string, string] => [
    file,
    `${own.length === 1 ? 'Column' : 'Columns'} ${formatList(own)}`,
  ]);
  return new Map(new Set(given.map(([, own]) => own)).size > 1 ? given : []);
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
