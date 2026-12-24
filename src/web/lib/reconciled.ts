// A second set of official figures for some measures. A publisher can reconcile the months of a year
// later and print them in a report, while its monthly table stays as it is. The site keeps the
// monthly table as its series and the other set in a table of data/, where both stand side by side.
import { oncePer } from '../../shared/once.ts';
import { formatNumber } from '../../shared/format.ts';
import { formatPeriod, periodRange } from '../../shared/periods.ts';
import { shownMeasures, type ShownMeasure } from '../../shared/shown.ts';
import type { RecordOf, Site } from './site.ts';

/** The tables, and which pair of columns belongs to each measure: "total-monthly", "total-reconciled". */
const tables: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  'oil-2025-reconciled': { combined: 'total', crude: 'crude', condensate: 'condensate' },
};
const ends = { here: '-monthly', after: '-reconciled' };

/** What the page of a measure shows beside its own pair, because the notes of its months name it. */
const besides: Readonly<Record<string, string>> = { combined: 'condensate' };

/** One figure as the monthly table prints it, and after reconciliation. */
export interface Pair {
  here: number | null;
  after: number | null;
}

export interface Reconciled {
  /** The table that has both sets: its id and its title. */
  table: { id: string; title: string };
  /** The document with the reconciled figures: "NUPRC annual report 2025". */
  report: string;
  unit: string;
  digits: number;
  /** By month, YYYY-MM. */
  months: ReadonlyMap<string, Pair>;
  /** The averages of whole years, as the table has them. */
  years: ReadonlyMap<number, Pair>;
  /** The months whose note says nothing that the table does not say. */
  told: readonly string[];
  /** The name and the pairs of another measure that belongs beside this one. */
  beside?: { name: string } & Pick<Reconciled, 'months' | 'years'>;
}

/** The second set for each measure that has one. */
export const reconciledFigures = oncePer((site: Site): ReadonlyMap<string, Reconciled> => {
  const measures = shownMeasures(site);
  const found = new Map<string, Reconciled>();
  for (const [id, columns] of Object.entries(tables)) {
    const table = site.find('tables', id);
    if (!table) continue;
    for (const [name, column] of Object.entries(columns)) {
      const measure = measures.get(name);
      const own = measure && pairsOf(table, column);
      if (!own) continue;
      const besideId = besides[name];
      const other = besideId ? pairsOf(table, columns[besideId] ?? '') : undefined;
      const otherName = measures.get(besideId ?? '')?.name;
      found.set(name, {
        table: { id, title: table.title },
        report: site.get('sources', table.source).shortLabel,
        ...{ unit: measure.unit, digits: measure.digits, ...own },
        told: toldBy(table, measure),
        ...(other && otherName ? { beside: { name: otherName, ...other } } : {}),
      });
    }
  }
  return found;
});

/** The series that a column repeats, although the record of the table does not say so. */
export function seriesOfColumn(table: string, column: string): string | undefined {
  return Object.entries(tables[table] ?? {}).find(([, own]) => column === own + ends.here)?.[0];
}

/** The months of a table by the name that its rows give them: "January 2025". */
const monthsOf = ({ covers }: RecordOf<'tables'>): ReadonlyMap<string, string> =>
  new Map(
    (covers ? periodRange(covers.from, covers.to) : []).map((period) => [
      formatPeriod(period),
      period,
    ]),
  );

function pairsOf(
  table: RecordOf<'tables'>,
  column: string,
): Pick<Reconciled, 'months' | 'years'> | undefined {
  const { columns, rows } = table;
  const known = monthsOf(table);
  const [here, after] = [ends.here, ends.after].map((end) =>
    columns.findIndex(({ id }) => id === column + end),
  ) as [number, number];
  if (here < 0 || after < 0) return undefined;
  const numberIn = (value: unknown) => (typeof value === 'number' ? value : null);
  const pairs = rows.map((row) => ({
    name: String(row[0]),
    pair: { here: numberIn(row[here]), after: numberIn(row[after]) },
  }));
  return {
    months: new Map(
      pairs.flatMap(({ name, pair }) => {
        const month = known.get(name);
        return month ? [[month, pair] as const] : [];
      }),
    ),
    years: new Map(
      pairs.flatMap(({ name, pair }) => {
        const [, year] = /^Year (\d{4})$/.exec(name) ?? [];
        return year ? [[Number(year), pair] as const] : [];
      }),
    ),
  };
}

/**
 * The months that all have one note with other figures in it, when each of these figures stands in
 * the row of the month, or one note that leads to the table. A note that says anything else stays a
 * note.
 */
function toldBy(
  table: RecordOf<'tables'>,
  { months, unit, digits }: ShownMeasure,
): readonly string[] {
  const known = monthsOf(table);
  const figures = new RegExp(`[\\d.,]*\\d(?= ${unit.replace('/', '\\/')})`, 'g');
  const inRow = new Map(
    table.rows.map((row) => [
      known.get(String(row[0])),
      new Set(row.map((value) => (typeof value === 'number' ? formatNumber(value, digits) : ''))),
    ]),
  );
  const alike = new Map<string, string[]>();
  for (const { period, note } of months) {
    const row = inRow.get(period);
    if (!note || !row) continue;
    const named = note.match(figures) ?? [];
    if (!(named.length ? named.every((own) => row.has(own)) : note.includes(table.shortTitle)))
      continue;
    const words = note.replace(figures, '');
    alike.set(words, [...(alike.get(words) ?? []), period]);
  }
  return [...alike.values()].filter((periods) => periods.length > 2).flat();
}
