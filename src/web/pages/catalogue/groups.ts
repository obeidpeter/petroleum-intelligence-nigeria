// Every series and table in groups, for the list. It is the same for every reader and every day.
import type { CoveredMonth } from '../../../shared/coverage.ts';
import { formatCount, formatDate } from '../../../shared/format.ts';
import { oncePer } from '../../../shared/once.ts';
import { originOfSeries, originOfTable } from '../../../shared/origins.ts';
import { formatPeriod, formatPeriodSpan } from '../../../shared/periods.ts';
import { hasFigure, shownMeasures } from '../../../shared/shown.ts';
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
          ...tables.map((item) => listTable(site, item)),
        ],
        methods: [...new Map(methods.map((method) => [method.to, method])).values()],
      };
    }),
  };
});

function listSeries(site: Site, series: RecordOf<'series'>): ListedDataset {
  const { id, name } = series;
  const { sources } = originOfSeries(site, series);
  const about = { id, name, ...originFor(site, series.source, sources) };
  if (isLinkOnly(site, sources)) return { ...about, ...withoutFigures(site, series.source) };
  const months = shownMeasures(site).get(id)?.months ?? [];
  const figures = months.filter(hasFigure);
  const [first, last] = [figures[0], figures.at(-1)];
  return {
    ...about,
    // The strip needs no more of a month than this.
    months: months.map(({ period, status }) => ({ period, status })),
    covers: first ? `Since ${formatPeriod(first.period)}` : 'No month has a figure',
    ...(last ? { newest: { when: formatPeriod(last.period, 'short'), status: last.status } } : {}),
    files: { csv: fileOf('series', id, 'csv'), json: fileOf('series', id, 'json') },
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
    files: { csv: fileOf('tables', id, 'csv'), json: fileOf('tables', id, 'json') },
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
