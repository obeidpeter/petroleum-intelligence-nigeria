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
      const { observations, source, ...about } = series;
      const origin = originOf(
        data,
        source,
        observations.map(({ release }) => release),
      );
      // Every grain that a series can have is an aggregate.
      const { credit, rule, sources } = creditFor(data, origin.sources, 'aggregates');
      return [
        [
          `series/${series.id}.json`,
          { ...about, rule, credit, sources, releases: origin.releases, observations },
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
