// index.json: every series, every measure that the site works out and every table, what it covers and
// where its files are.
import { hasFixedDay, latestPeriod, nextExpected } from '../../../shared/freshness.ts';
import { listMeasures } from '../../../shared/measures.ts';
import { addMonths } from '../../../shared/periods.ts';
import type { Entity, SiteData } from '../../../shared/types.ts';
import {
  creditFor,
  fileLinks,
  originOf,
  originOfDerived,
  originOfTable,
  type Publication,
} from '../publication.ts';

export default ((data) => ({
  'index.json': {
    checkedOn: data.site.checkedOn,
    ...creditOfAll(data),
    series: data.series.map((series) => {
      const { id, name, unit, group, quantity, source, cadence, observations } = series;
      const origin = originOf(
        data,
        source,
        observations.map(({ release }) => release),
      );
      const { credit, rule } = creditFor(data, origin.sources, 'aggregates');
      const latest = latestPeriod(observations);
      // A publisher without a fixed day has neither a usual delay nor an expected day.
      const lagDays = hasFixedDay(cadence) ? cadence.lagDays : null;
      return {
        id,
        name,
        unit,
        group,
        quantity,
        ...figuresIn(observations),
        /** Days after the end of a month until its figure usually appears. */
        lagDays,
        /** Whoever reads the file compares this with today's date. */
        next: latest === undefined ? null : nextMonth(latest, lagDays),
        rule,
        credit,
        files: fileLinks('series', id),
      };
    }),
    derived: listMeasures(data).flatMap((measure) => {
      const { id, name, unit, group, quantity, formula, months } = measure;
      if (!formula) return [];
      const { credit, rule } = creditFor(data, originOfDerived(data, id).sources, 'aggregates');
      return [
        {
          ...{ id, name, unit, group, quantity, formula },
          ...figuresIn(months),
          rule,
          credit,
          files: fileLinks('derived', id),
        },
      ];
    }),
    tables: data.tables.map((table) => {
      const { id, title, group, asOf, covers, rows, checkedOn } = table;
      const { credit, rule } = creditFor(data, originOfTable(data, table).sources, 'aggregates');
      return {
        id,
        title,
        group,
        ...(asOf === undefined ? {} : { asOf }),
        ...(covers === undefined ? {} : { covers }),
        rows: rows.length,
        checkedOn,
        rule,
        credit,
        files: fileLinks('tables', id),
      };
    }),
  },
})) satisfies Publication;

const nextMonth = (latest: string, lagDays: number | null) =>
  lagDays === null ? { period: addMonths(latest, 1), on: null } : nextExpected(latest, lagDays);

/** The index holds counts and months of every series and table, so it credits all their sources. */
function creditOfAll(data: SiteData) {
  const { credit, rule } = creditFor(
    data,
    [
      ...data.series.flatMap(({ source, observations }) =>
        originOf(
          data,
          source,
          observations.map(({ release }) => release),
        ),
      ),
      ...data.tables.map((table) => originOfTable(data, table)),
    ].flatMap(({ sources }) => sources),
    'aggregates',
  );
  return { credit, rule };
}

type Months = readonly Pick<Entity.Observation, 'period' | 'value' | 'status'>[];

/** Which months have a figure, and how final the figures are. */
const figuresIn = (months: Months) => ({
  from: months.find(({ value }) => value !== null)?.period ?? null,
  to: latestPeriod(months) ?? null,
  figures: months.filter(({ value }) => value !== null).length,
  statuses: countStatuses(months),
});

/** How many months have each status, such as { reported: 6, provisional: 2 }. */
function countStatuses(months: Months) {
  const counts: Partial<Record<Entity.Observation['status'], number>> = {};
  for (const { status } of months) counts[status] = (counts[status] ?? 0) + 1;
  return counts;
}
