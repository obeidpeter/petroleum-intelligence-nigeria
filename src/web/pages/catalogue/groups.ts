// Every series and table in groups, for the list. It is the same for every reader and every day.
import type { CoveredMonth } from '../../../shared/coverage.ts';
import { formatCount, formatDate } from '../../../shared/format.ts';
import { oncePer } from '../../../shared/once.ts';
import { originOfDerived, originOfSeries, originOfTable } from '../../../shared/origins.ts';
import { formatPeriod, formatPeriodSpan } from '../../../shared/periods.ts';
import type { Formula } from '../../../shared/measures.ts';
import { hasFigure, shownMeasures, type ShownMeasure } from '../../../shared/shown.ts';
import { sourceUses } from '../../lib/labels.ts';
import { rulesOf } from '../../components/terms/rules.ts';
import type { RecordOf, Site } from '../../lib/site.ts';
import { calendarTo, type Calendar } from './calendar.ts';
import { nameSources, nameUses, type NamedSources } from './dataset.ts';
import { fileOf, isLinkOnly } from './files.ts';
import { methodsOf, type Method } from './methods.ts';

export interface ListedDataset {
  id: string;
  name: string;
  sources: NamedSources;
  /** Only for a series: a block for each. */
  months?: readonly CoveredMonth[];
  /** What the strip does not say: "Since January 2006", "34 rows, January 2024 to October 2026". */
  covers: string;
  /** The newest month with a figure. */
  newest?: { when: string; status?: CoveredMonth['status'] };
  /** What the terms allow, in a few words. */
  use: string;
  /** Left out when the terms allow a link only. */
  files?: { csv: `/${string}`; json: `/${string}` };
  /** The address of the publisher, when there are no files. */
  url?: string;
}

export interface DatasetGroup {
  id: string;
  title: string;
  datasets: ListedDataset[];
  methods: Method[];
}

export interface Catalogue {
  groups: DatasetGroup[];
  calendar: Calendar;
}

export const catalogueOf = oncePer((site: Site): Catalogue => {
  const measures = shownMeasures(site);
  const last = [...measures.values()].flatMap(({ months }) => months.at(-1)?.period ?? []);
  const newest = last.sort().at(-1) ?? site.site.checkedOn.slice(0, 7);

  const series = [...site.series].sort((a, b) => a.display.order - b.display.order);
  const titles = [...new Set([...series, ...site.tables].map(({ group }) => group))];
  return {
    calendar: calendarTo(newest),
    groups: titles.map((title) => {
      const own = series.filter(({ group }) => group === title);
      const tables = site.tables.filter(({ group }) => group === title);
      const methods = [...own, ...tables].flatMap((dataset) => methodsOf(site, dataset));
      return {
        id: title.toLowerCase().replaceAll(' ', '-'),
        title,
        datasets: [
          ...own.map((item) => listSeries(site, item)),
          ...derivedMeasures(site)
            .filter(({ group }) => group === title)
            .map((item) => listDerived(site, item)),
          ...tables.map((item) => listTable(site, item)),
        ],
        methods: [...new Map(methods.map((method) => [method.to, method])).values()],
      };
    }),
  };
});

export type DerivedMeasure = ShownMeasure & { formula: Formula };

/** The measures that the site works out from the series. */
export const derivedMeasures = (site: Site): DerivedMeasure[] =>
  [...shownMeasures(site).values()].filter((measure): measure is DerivedMeasure =>
    Boolean(measure.formula),
  );

function listSeries(site: Site, series: RecordOf<'series'>): ListedDataset {
  const { id, shortName } = series;
  const { sources } = originOfSeries(site, series);
  const about = { id, name: shortName, ...originFor(site, series.source, sources) };
  if (isLinkOnly(site, sources)) return { ...about, ...withoutFigures(site, series.source) };
  return { ...about, ...figuresOf(site, id), files: filesOf('series', id) };
}

function listDerived(site: Site, { id, name }: DerivedMeasure): ListedDataset {
  const { sources } = originOfDerived(site, id);
  const [main = ''] = sources;
  const about = { id, name, ...originFor(site, main, sources) };
  if (isLinkOnly(site, sources)) return { ...about, ...withoutFigures(site, main) };
  const { covers, ...figures } = figuresOf(site, id);
  return {
    ...about,
    ...figures,
    covers: `${covers}, worked out by this site`,
    files: filesOf('derived', id),
  };
}

const filesOf = (folder: Parameters<typeof fileOf>[0], id: string) => ({
  csv: fileOf(folder, id, 'csv'),
  json: fileOf(folder, id, 'json'),
});

/** The months of a measure, and what is said about them. */
function figuresOf(site: Site, id: string) {
  const months = shownMeasures(site).get(id)?.months ?? [];
  const figures = months.filter(hasFigure);
  const [first, last] = [figures[0], figures.at(-1)];
  return {
    // The strip needs no more of a month than this.
    months: months.map(({ period, status }) => ({ period, status })),
    covers: first ? `Since ${formatPeriod(first.period)}` : 'No month has a figure',
    ...(last ? { newest: { when: formatPeriod(last.period, 'short'), status: last.status } } : {}),
  };
}

function listTable(site: Site, table: RecordOf<'tables'>): ListedDataset {
  const { id, title, rows, covers, asOf } = table;
  const { sources } = originOfTable(site, table);
  const about = { id, name: title, ...originFor(site, table.source, sources) };
  if (isLinkOnly(site, sources)) return { ...about, ...withoutFigures(site, table.source) };
  const time = covers ? formatPeriodSpan(covers.from, covers.to) : asOf ? formatDate(asOf) : '';
  const newest = covers?.to ?? asOf?.slice(0, 7);
  const size = `Table with ${formatCount(rows.length, 'row')}`;
  return {
    ...about,
    covers: covers ? `${size}, ${time}` : `${size}, as of ${time}`,
    ...(newest ? { newest: { when: formatPeriod(newest, 'short') } } : {}),
    files: filesOf('tables', id),
  };
}

const originFor = (site: Site, main: string, ids: readonly string[]) => ({
  sources: nameSources(site, main, ids),
  use: nameUses(rulesOf(site, ids)),
});

const withoutFigures = (site: Site, source: string) => ({
  covers: 'The terms of the publisher allow a link only',
  use: sourceUses.link.label,
  url: site.get('sources', source).url,
});
