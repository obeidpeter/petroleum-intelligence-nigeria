// One JSON file and one CSV file for each table.
import { toCsv } from '../../../shared/csv.ts';
import {
  creditFor,
  monthsOfRow,
  originCellsOfRow,
  originColumns,
  originOfTable,
  type Publication,
} from '../publication.ts';

/** For a table with a last row that is not one like the others. */
const lastRowWords = {
  total: 'This row is the total of the rows above.',
  year: 'This row is for the whole year: averages weighted by the days in each month, and percentages worked out from those averages.',
};

export default ((data) =>
  Object.fromEntries(
    data.tables.flatMap((table) => {
      const { rows, columns, ...about } = table;
      const origin = originOfTable(data, table);
      // The checks refuse a table with single rows when its source allows aggregates only.
      const { credit, rule, sources } = creditFor(data, origin.sources, 'aggregates');
      const note = table.notes.join(' ');
      return [
        [
          `tables/${table.id}.json`,
          {
            ...about,
            // JSON leaves these out. "sources" and "releases" have them in full.
            ...{ source: undefined, release: undefined },
            rule,
            credit,
            sources,
            releases: origin.releases,
            columns,
            rows,
          },
        ],
        [
          `tables/${table.id}.csv`,
          toCsv([
            [
              ...columns.map(({ label, unit }) => (unit ? `${label} (${unit})` : label)),
              'figures_for',
              'note',
              ...originColumns,
            ],
            ...rows.map((row, index) => [
              ...row,
              monthsOfRow(data, table, index),
              // Whoever adds up a column has to leave this row out.
              table.lastRow && index === rows.length - 1
                ? `${lastRowWords[table.lastRow]} ${note}`
                : note,
              ...originCellsOfRow(data, table, index),
            ]),
          ]),
        ],
      ];
    }),
  )) satisfies Publication;
