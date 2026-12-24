// One JSON file and one CSV file for each series.
import { toCsv } from '../../../shared/csv.ts';
import type { Entity } from '../../../shared/types.ts';
import {
  creditFor,
  originCells,
  originColumns,
  originOf,
  type Publication,
} from '../publication.ts';

export default ((data) =>
  Object.fromEntries(
    data.series.flatMap((series) => {
      const { observations, source, annual, ...about } = series;
      const origin = originOf(
        data,
        source,
        observations.map(({ release }) => release),
      );
      const reports = annual?.map((year) => year.source) ?? [];
      // Every grain that a series can have is an aggregate.
      const { credit, rule, sources } = creditFor(
        data,
        [...origin.sources, ...reports],
        'aggregates',
      );
      return [
        [
          `series/${series.id}.json`,
          {
            ...{ ...about, rule, credit, sources, releases: origin.releases },
            // What the publisher prints for whole years, which the months do not always give.
            ...(annual ? { annual } : {}),
            observations,
          },
        ],
        [
          `series/${series.id}.csv`,
          toCsv([
            ['period', 'value', 'unit', 'status', 'note', ...originColumns],
            ...observations.map((row) => [
              row.period,
              row.value,
              series.unit,
              row.status,
              notesOf(row),
              ...originCells(data, source, row.release),
            ]),
          ]),
        ],
      ];
    }),
  )) satisfies Publication;

const notesOf = ({ note, revisionNote }: Entity.Observation) =>
  [note, revisionNote].filter(Boolean).join(' ');
