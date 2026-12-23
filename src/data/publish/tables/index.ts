// One JSON file and one CSV file for each table.
import { toCsv } from '../../../shared/csv.ts';
import {
  creditFor,
  originCellsOfRow,
  originColumns,
  originOfTable,
  type Publication,
} from '../publication.ts';

export default ((data) =>
  Object.fromEntries(
    data.tables.flatMap((table) => {
      const { rows, columns, ...about } = table;
      const origin = originOfTable(data, table);
      // The checks refuse a table with single rows when its source allows aggregates only.
      const { credit, rule, sources } = creditFor(data, origin.sources, 'aggregates');
      const { asOf, covers, notes } = table;
      const cells = [covers ? `${covers.from} to ${covers.to}` : asOf, notes.join(' ')];
      return [
        [
          `tables/${table.id}.json`,
          {
            ...about,
            // JSON leaves these out. "sources" and "releases" have them in full.
            ...{ source: undefined, release: undefined, otherReleases: undefined },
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
            ...rows.map((row) => [...row, ...cells, ...originCellsOfRow(data, table, row)]),
          ]),
        ],
      ];
    }),
  )) satisfies Publication;
