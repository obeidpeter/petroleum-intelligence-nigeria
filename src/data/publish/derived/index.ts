// One JSON file and one CSV file for each measure that the site works out from two others. A row has
// both of the figures behind the result, so that a reader can work it out again.
import { toCsv } from '../../../shared/csv.ts';
import { inputsOf, listMeasures, seriesBehind } from '../../../shared/measures.ts';
import {
  creditFor,
  joinCells,
  originCells,
  originColumns,
  originOfDerived,
  type Publication,
} from '../publication.ts';

export default ((data) => {
  const measures = new Map(listMeasures(data).map((measure) => [measure.id, measure]));
  return Object.fromEntries(
    [...measures.values()].flatMap((measure) => {
      const { id, name, shortName, description, group, unit, quantity, digits, formula } = measure;
      if (!formula) return [];
      const inputs = inputsOf(formula).flatMap((input) => measures.get(input) ?? []);
      const origin = originOfDerived(data, id);
      const annual = measure.annual?.map((year) => ({
        ...year,
        value: Number(year.value.toFixed(digits)),
      }));
      const reports = annual?.flatMap(({ cites }) => cites.map((cite) => cite.source)) ?? [];
      const { credit, rule, sources } = creditFor(
        data,
        [...origin.sources, ...reports],
        'aggregates',
      );
      const observations = measure.months.map(({ period, value, status, note, revisionNote }) => ({
        period,
        value: value === null ? null : Number(value.toFixed(digits)),
        status,
        ...(note ? { note } : {}),
        ...(revisionNote ? { revisionNote } : {}),
      }));
      const behind = seriesBehind(measures, id).flatMap(
        (input) => data.series.find((series) => series.id === input) ?? [],
      );
      return [
        [
          `derived/${id}.json`,
          {
            ...{ id, name, shortName, description, group, unit, quantity, formula },
            ...{ rule, credit, sources, releases: origin.releases },
            ...(annual ? { annual } : {}),
            observations,
          },
        ],
        [
          `derived/${id}.csv`,
          toCsv([
            [
              ...['period', 'value', 'unit', 'status'],
              ...inputs.map((input) => `${input.name} (${input.unit})`),
              'note',
              ...originColumns,
            ],
            ...observations.map(({ period, value, status, note, revisionNote }) => [
              ...[period, value, unit, status],
              ...inputs.map(
                ({ months }) => months.find((month) => month.period === period)?.value ?? null,
              ),
              [note, revisionNote].filter(Boolean).join(' '),
              ...joinCells(
                behind.map(({ source, observations: months }) =>
                  originCells(
                    data,
                    source,
                    months.find((month) => month.period === period)?.release,
                  ),
                ),
              ),
            ]),
          ]),
        ],
      ];
    }),
  );
}) satisfies Publication;
