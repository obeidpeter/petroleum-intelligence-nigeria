// index.json: every series and table, what it covers and where its files are.
import { latestPeriod, nextExpected } from '../../../shared/freshness.ts';
import type { Entity } from '../../../shared/types.ts';
import { creditFor, fileLinks, originOf, type Publication } from '../publication.ts';

export default ((data) => ({
  'index.json': {
    checkedOn: data.site.checkedOn,
    series: data.series.map((series) => {
      const { id, name, unit, group, quantity, source, cadence, observations } = series;
      const origin = originOf(
        data,
        source,
        observations.map(({ release }) => release),
      );
      const { credit, rule } = creditFor(data, origin.sources, 'aggregates');
      const latest = latestPeriod(observations);
      return {
        id,
        name,
        unit,
        group,
        quantity,
        from: observations.find(({ value }) => value !== null)?.period ?? null,
        to: latest ?? null,
        figures: observations.filter(({ value }) => value !== null).length,
        statuses: countStatuses(observations),
        /** Days after the end of a month until its figure usually appears. */
        lagDays: cadence.lagDays,
        /** The page compares this with today's date. */
        next: latest === undefined ? null : nextExpected(latest, cadence.lagDays),
        rule,
        credit,
        files: fileLinks('series', id),
      };
    }),
    tables: data.tables.map((table) => {
      const { id, title, group, source, release, asOf, covers, rows, checkedOn } = table;
      const { credit, rule } = creditFor(
        data,
        originOf(data, source, [release]).sources,
        'aggregates',
      );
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

/** How many months have each status, such as { reported: 6, provisional: 2 }. */
function countStatuses(observations: readonly Entity.Observation[]) {
  const counts: Partial<Record<Entity.Observation['status'], number>> = {};
  for (const { status } of observations) counts[status] = (counts[status] ?? 0) + 1;
  return counts;
}
