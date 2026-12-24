import { formatList, formatQuantity } from '../../../shared/format.ts';
import { oncePer } from '../../../shared/once.ts';
import { packMeasure } from '../../../shared/packed.ts';
import { comparePeriods, formatPeriod, monthsBetween } from '../../../shared/periods.ts';
import { shownMeasures } from '../../../shared/shown.ts';
import { sourceForChart } from '../../components/chart/chart-props.ts';
import { entriesOf } from '../../lib/entries.ts';
import type { PageModule } from '../../lib/page.ts';
import { readQuery, type QueryNotice } from '../../lib/query.ts';
import { reconciledFigures } from '../../lib/reconciled.ts';
import type { Site } from '../../lib/site.ts';
import { toDescription } from '../../lib/text.ts';
import { choicesOf } from './choices.ts';
import { ExplorePage, type ExploreProps } from './explore.tsx';
import { explorerParameters, mostMeasures, type ExplorerValues, type Span } from './parameters.ts';
import { pageTitleOf, rangeOf, type AllOthers, type Range } from './view.ts';

/** The first and the newest month of all measures. */
const spanOf = oncePer((site: Site): Span => {
  const choices = choicesOf(site);
  const first = choices.map((choice) => choice.first).sort(comparePeriods)[0];
  const last = choices
    .map((choice) => choice.last)
    .sort(comparePeriods)
    .at(-1);
  if (!first || !last) throw new RangeError('No measure has a figure');
  return { first, last };
});

/** The sources of every measure, because a reader can add one without a new page. */
const sourcesOf = oncePer((site: Site) => {
  const ids = [...shownMeasures(site).values()].flatMap(({ sources, months }) => [
    ...sources,
    ...months.flatMap((month) => month.sources),
  ]);
  return [...new Set(ids)].map((id) => sourceForChart(site, id));
});

const packed = oncePer(packMeasure);

/** The other official figures of every measure that has them, because a reader can add one. */
const othersOf = oncePer((site: Site): AllOthers =>
  Object.fromEntries(
    [...reconciledFigures(site)].map(([id, { table, report, unit, digits, years, told }]) => [
      id,
      {
        ...{ table, report, told },
        years: [...years].flatMap(([year, { after }]) =>
          after === null ? [] : [{ year, figure: formatQuantity(after, unit, digits) }],
        ),
      },
    ]),
  ),
);

/** A month to compare has to be one of the months shown. */
function monthNotice({ month }: ExplorerValues, range: Range | undefined): QueryNotice[] {
  if (!month || !range || (month >= range.from && month <= range.to)) return [];
  return [
    {
      name: 'month',
      text: `The link asks for ${formatPeriod(month)} as the month to compare, which is not among the months shown. The page uses the newest one that all measures have.`,
    },
  ];
}

/** Each parameter, and what is hard to show: many months, many units, gaps, nothing at all. */
function examplesOf(site: Site): string[] {
  const { first, last } = spanOf(site);
  const byLength = [...choicesOf(site)].sort(
    (a, b) => monthsBetween(b.first, b.last) - monthsBetween(a.first, a.last),
  );
  const [longest] = byLength;
  const latest = [...byLength].sort((a, b) => comparePeriods(b.first, a.first))[0];
  if (!longest || !latest) return [];
  /** The longest measure of each unit. */
  const units = [...new Set(byLength.map(({ unit }) => unit))].map(
    (unit) => byLength.find((choice) => choice.unit === unit)?.id ?? '',
  );
  const withGaps = byLength.filter(({ id }) =>
    shownMeasures(site)
      .get(id)
      ?.months.some(({ status }) => status === 'missing'),
  );
  const four = units.slice(0, mostMeasures).join();
  return [
    `s=${longest.id}`,
    `s=${longest.id}&view=table&zero=1`,
    `s=${four}`,
    `s=${four}&mode=index&view=table`,
    ...(withGaps[0] ? [`s=${withGaps[0].id}&mode=mom&with=first`] : []),
    `s=${latest.id}&from=${first}&to=${first}`,
    `s=${longest.id},${latest.id}&from=${latest.first}&to=${last}&month=${latest.last}&with=mom`,
    's=none',
  ].map((query) => `/explore?${query}`);
}

export default {
  id: 'explore',
  paths: ['/explore'],
  nav: { order: 10, place: 'bar' },
  load({ site, query, today, fileSize }) {
    const choices = choicesOf(site);
    const span = spanOf(site);
    const names = Object.fromEntries(choices.map(({ id, name }) => [id, name]));
    const { values, notices } = readQuery(query, explorerParameters(names, span));
    const measures = values.s.flatMap((id) => shownMeasures(site).get(id) ?? []);
    const range = rangeOf(measures, values);
    return {
      notices: [...notices, ...monthNotice(values, range)],
      explorer: {
        ...{ values, today, span, choices },
        measures: measures.map(packed),
        sources: sourcesOf(site),
        others: othersOf(site),
        sizes: Object.fromEntries(
          choices.flatMap(({ id, from }) =>
            from ? [] : [[id, fileSize(`/data/v1/series/${id}.csv`)]],
          ),
        ),
      },
    };
  },
  head({ explorer: { values, choices } }) {
    const chosen = values.s.flatMap((id) => choices.find((choice) => choice.id === id) ?? []);
    return {
      title: pageTitleOf(chosen),
      description: toDescription(
        chosen.length
          ? `${formatList(chosen.map(({ name }) => name))}: every month as a chart and a table, compared with earlier months.`
          : 'Compare up to four measures of oil, gas, fuel supply, drilling and prices over time.',
      ),
    };
  },
  component: ExplorePage,
  addresses: () => ['/explore'],
  examples: examplesOf,
  search: (site) => entriesOf(site, 'explore'),
} satisfies PageModule<ExploreProps>;
