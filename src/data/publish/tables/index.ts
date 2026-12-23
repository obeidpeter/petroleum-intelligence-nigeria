// One JSON file and one CSV file for each table.
import { toCsv } from '../../../shared/csv.ts';
import {
  creditFor,
  originCells,
  originColumns,
  originOf,
  type Publication,
} from '../publication.ts';

export default ((data) =>
  Object.fromEntries(
    data.tables.flatMap((table) => {
      const { source, release, rows, columns, ...about } = table;
      const origin = originOf(data, source, [release, ...(table.rowReleases ?? [])]);
      // The checks refuse a table with single rows when its source allows aggregates only.
      const { credit, rule, sources } = creditFor(data, origin.sources, 'aggregates');
      const { asOf, covers, notes, rowReleases } = table;
      /** What a row is for and where it is from. */
      const cellsOf = (index: number) => {
        const own = rowReleases?.[index];
        // A row with a file of its own is for the months of that file.
        const months = own ? data.releases.find(({ id }) => id === own)?.covers : covers;
        return [
          months ? `${months.from} to ${months.to}` : asOf,
          notes.join(' '),
          ...originCells(data, source, own ?? release),
        ];
      };
      return [
        [
          `tables/${table.id}.json`,
          { ...about, rule, credit, sources, releases: origin.releases, columns, rows },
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
            ...rows.map((row, index) => [...row, ...cellsOf(index)]),
          ]),
        ],
      ];
    }),
  )) satisfies Publication;
