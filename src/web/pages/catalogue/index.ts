import type { MonthStatus } from '../../../shared/measures.ts';
import { oncePer } from '../../../shared/once.ts';
import { shownMeasures } from '../../../shared/shown.ts';
import { entriesOf } from '../../lib/entries.ts';
import { NotFound, type PageModule, type PageRequest } from '../../lib/page.ts';
import type { Site } from '../../lib/site.ts';
import { toDescription, toTitle } from '../../lib/text.ts';
import { CataloguePage, type CatalogueProps } from './catalogue.tsx';
import type { DatasetText } from './dataset.ts';
import { indexFile } from './files.ts';
import { catalogueOf, derivedMeasures } from './groups.ts';
import { LinkOnlyPage } from './link-only.tsx';
import { loadDerived, loadSeries, type SeriesProps } from './load-series.ts';
import { loadTable, type TableProps } from './load-table.ts';
import { SeriesPage } from './series.tsx';
import { TablePage } from './table.tsx';

type Props =
  | ({ page: 'list' } & CatalogueProps)
  | ({ page: 'series' } & SeriesProps)
  | ({ page: 'table' } & TableProps)
  | ({ page: 'link-only' } & DatasetText);

const order: readonly MonthStatus[] = [
  'reported',
  'provisional',
  'revised',
  'missing',
  'not_yet_published',
];

/** The statuses that at least one strip has. */
const statusesOf = oncePer((site: Site) => {
  const found = new Set(
    catalogueOf(site).groups.flatMap(({ datasets }) =>
      datasets.flatMap(({ months = [] }) => months.map(({ status }) => status)),
    ),
  );
  return order.filter((status) => found.has(status));
});

function loadList({ site, fileSize }: PageRequest): CatalogueProps {
  return {
    ...catalogueOf(site),
    series: site.series.length,
    derived: derivedMeasures(site).length,
    tables: site.tables.length,
    statuses: statusesOf(site),
    checkedOn: site.site.checkedOn,
    index: {
      name: 'This catalogue as a file',
      format: 'JSON',
      href: indexFile,
      bytes: fileSize(indexFile),
      note: 'Everything in this list with its months, its terms and the addresses of its files, for a program.',
    },
  };
}

function loadMeasure(request: PageRequest, id: string): SeriesProps | DatasetText | undefined {
  const series = request.site.find('series', id);
  if (series) return loadSeries(request, series);
  const derived = derivedMeasures(request.site).find((measure) => measure.id === id);
  return derived && loadDerived(request, derived);
}

function loadDataset(request: PageRequest, id: string): Props | NotFound {
  const { site } = request;
  const props = loadMeasure(request, id);
  if (props)
    return 'files' in props ? { page: 'series', ...props } : { page: 'link-only', ...props };
  const table = site.find('tables', id);
  if (!table) return new NotFound();
  const whole = loadTable(request, table);
  return 'files' in whole ? { page: 'table', ...whole } : { page: 'link-only', ...whole };
}

export default {
  id: 'catalogue',
  paths: ['/catalogue', '/catalogue/:id'],
  within: 'sources',
  load(request) {
    const { id } = request.params;
    return id ? loadDataset(request, id) : { page: 'list', ...loadList(request) };
  },
  head(props) {
    switch (props.page) {
      case 'list':
        return {
          title: 'Data catalogue: oil, gas and fuel figures for Nigeria',
          description: `${props.series} monthly series and ${props.tables} tables with the months on record, the terms of the publishers, and files as CSV and JSON.`,
        };
      case 'series':
        return {
          title: toTitle(props.name, ': data, months and files', ': data and files', ': data'),
          description: toDescription(
            `${props.name} for ${props.span}: figures, method, notes, files of the publisher and downloads. ${props.lede}`,
          ),
        };
      case 'table':
        return {
          title: toTitle(props.name, ': table and files', ': table'),
          description: toDescription(
            `${props.lede} The whole table with its notes, its source and its files.`,
          ),
        };
      case 'link-only':
        return {
          title: toTitle(props.name, ': where to find it'),
          description: toDescription(
            `Where the figures are published, and why this site does not repeat them. ${props.lede}`,
          ),
        };
    }
  },
  component(props) {
    switch (props.page) {
      case 'list':
        return CataloguePage(props);
      case 'series':
        return SeriesPage(props);
      case 'table':
        return TablePage(props);
      case 'link-only':
        return LinkOnlyPage(props);
    }
  },
  addresses: (site) => [
    '/catalogue',
    ...[...shownMeasures(site).values(), ...site.tables].map(({ id }) => `/catalogue/${id}`),
  ],
  search: (site) => entriesOf(site, 'catalogue'),
} satisfies PageModule<Props>;
