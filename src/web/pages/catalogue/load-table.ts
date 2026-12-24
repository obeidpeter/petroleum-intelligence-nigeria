import { formatDate, formatNumber } from '../../../shared/format.ts';
import { originOfTable } from '../../../shared/origins.ts';
import { formatPeriod, formatPeriodSpan, isPeriod } from '../../../shared/periods.ts';
import { spellOutUnit } from '../../../shared/units.ts';
import { newestFirst, publisherFile } from '../../components/publisher-files/files.ts';
import type { PageRequest } from '../../lib/page.ts';
import type { RecordOf } from '../../lib/site.ts';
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
  last?: { kind: 'total' | 'average'; row: (string | null)[] };
  /** What each short unit in the heads means. */
  units: string[];
  notes: string[];
  /** The series that columns of the table repeat. */
  repeats: { column: string; id: string; name: string }[];
}

/** The page of a table, or what may be said when its terms allow a link only. */
export function loadTable({ site, fileSize }: PageRequest, table: Table): TableProps | DatasetText {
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
  return {
    ...text,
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
    repeats: columns.flatMap(({ label, series }) =>
      series ? [{ column: label, id: series, name: site.get('series', series).name }] : [],
    ),
    publisherFiles: newestFirst(origin.releases).map((release) => publisherFile(release)),
    citation: citationOf(site, origin, `${title}, ${covers ? time : `as of ${time}`}`),
  };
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
