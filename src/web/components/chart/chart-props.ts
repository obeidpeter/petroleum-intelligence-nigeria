// Makes the props of the charts from the records. It runs in the worker, in load() of a page.
import { latestPeriod } from '../../../shared/freshness.ts';
import { withoutNoise } from '../../../shared/measures.ts';
import { formatPeriod } from '../../../shared/periods.ts';
import { shownMeasures, type ShownMeasure } from '../../../shared/shown.ts';
import { citedSource } from '../../lib/cites.ts';
import type { Site } from '../../lib/site.ts';
import { lineOf } from '../line-key/lines.ts';
import type { BarsIslandProps } from './bars.island.tsx';
import { restOf, type BarsData } from './bars.ts';
import type { ChartIslandProps } from './chart.island.tsx';
import type { ChartSource } from './citing.ts';
import {
  cutMeasure,
  monthsWithFigures,
  showMeasures,
  sourcesOf,
  toChartMeasures,
  type ChartMode,
} from './figures.ts';
import { namesOf, summarize } from './words.ts';

function measureOf(site: Site, id: string): ShownMeasure {
  const measure = shownMeasures(site).get(id);
  if (!measure) throw new RangeError(`There is no measure "${id}"`);
  return measure;
}

export interface ChartWish {
  /** Starts every id in the chart. Different for every chart of a page. */
  id: string;
  /** The ids of one to four measures. */
  measures: readonly string[];
  /** Heads the image and the citation. The names of the measures when left out. */
  title?: string;
  /** What the chart shows. The newest, highest and lowest figures when left out. */
  sentence?: string;
  /** YYYY-MM. The whole record when left out, with the months that are still to come. */
  from?: string;
  to?: string;
  mode?: ChartMode;
  /** A small plot for each measure, side by side. */
  panels?: boolean;
  /** A month to compare the chosen one with: YYYY-MM. */
  compared?: string;
  /** Measures without a line. The readout, the table and the files have them. */
  withoutLine?: readonly string[];
  /** Offers the same chart in the explorer. */
  explore?: boolean;
}

/** Without the day, because a page keeps what is the same on every day. load() adds it. */
type Undated<Props> = Omit<Props, 'openedOn'>;

/** The props of the island "chart/chart" for these measures, but for `openedOn`. */
export function chartProps(site: Site, wish: ChartWish): Undated<ChartIslandProps> {
  const { id, title, sentence, mode = 'value', panels, withoutLine = [], compared, explore } = wish;
  const all = toChartMeasures(wish.measures.map((name) => measureOf(site, name)));
  const known = monthsWithFigures(all);
  const from = wish.from ?? known?.first ?? '';
  const to = wish.to ?? lastMonth(wish.measures.map((name) => measureOf(site, name)));
  // The explorer ends with the newest figure, and says so to a link that asks for more.
  const newest = known && known.last < to ? known.last : to;
  const measures = all.map((measure) => ({
    ...cutMeasure(measure, from, to, mode),
    ...(withoutLine.includes(measure.id) ? { noLine: true } : {}),
  }));
  const figures = showMeasures(measures, from, to, mode);
  return {
    ...{ id, title: title ?? namesOf(figures), sentence: sentence ?? summarize(figures) },
    ...{ measures, from, to, mode },
    sources: sourcesOf(figures).map((source) => sourceForChart(site, source)),
    ...(panels ? { panels } : {}),
    ...(compared ? { compared } : {}),
    ...(explore
      ? {
          explore: {
            ...{ s: wish.measures.join(','), from, to: newest },
            ...(mode === 'value' ? {} : { mode }),
          },
        }
      : {}),
  };
}

const lastMonth = (measures: readonly ShownMeasure[]): string =>
  measures.reduce((last, { months }) => {
    const own = months.at(-1)?.period ?? '';
    return own > last ? own : last;
  }, '');

/** A source with everything that a chart says about it. */
export function sourceForChart(site: Site, id: string): ChartSource {
  const { publisher, title, checkedOn } = site.get('sources', id);
  return { ...citedSource(site, { source: id }), id, publisher, title, readOn: checkedOn };
}

/**
 * The parts of a total in the newest month in which the total has a figure, or in the given one, in
 * the unit of every other page. The figures of the publisher stand below them, and what its rounding
 * leaves over comes from those. A part without a figure says so. Undefined when there is no such
 * month.
 */
export function partsProps(
  site: Site,
  wish: { id: string; title: string; total: string; parts: readonly string[]; month?: string },
): (Undated<BarsIslandProps> & { month: string }) | undefined {
  const total = measureOf(site, wish.total);
  const newest = latestPeriod(total.months);
  const month = wish.month ?? newest;
  const monthOf = ({ months }: ShownMeasure) => months.find(({ period }) => period === month);
  const printedOf = (own: ReturnType<typeof monthOf>) => own?.published ?? own?.value ?? 0;
  const whole = monthOf(total);
  if (!month || !whole || whole.value === null) return undefined;
  const measures = wish.parts.map((name) => measureOf(site, name));
  const parts = measures.map(monthOf);
  const { unit, digits, published } = total;
  const rest = restOf(parts.map(printedOf), printedOf(whole), (published ?? total).digits);
  const asPrinted = (own: ReturnType<typeof monthOf>) =>
    published && own?.published !== undefined ? { printed: own.published } : {};
  /** A small part can have a unit of its own on other pages. Here all bars have that of the total. */
  const inUnitOfTotal = (measure: ShownMeasure, own: ReturnType<typeof monthOf>) =>
    measure.unit === unit || !own?.published || !whole.value
      ? (own?.value ?? null)
      : withoutNoise((own.published / printedOf(whole)) * whole.value);
  const data: BarsData = {
    ...{ title: `${wish.title}, ${formatPeriod(month)}`, of: 'Part', unit, digits },
    ...(published ? { printed: published } : {}),
    bars: measures.map((measure, index) => {
      const { status = 'missing' } = parts[index] ?? {};
      return {
        ...{ name: measure.name, value: inUnitOfTotal(measure, parts[index]), status },
        ...{ line: lineOf(measure.id), ...asPrinted(parts[index]) },
      };
    }),
    total: { name: total.name, value: whole.value, status: whole.status, ...asPrinted(whole) },
    ...(rest
      ? {
          rest: published
            ? {
                name: rest.name,
                // "+ 0" turns a rounded −0 into 0.
                value: Number(((rest.value / printedOf(whole)) * whole.value).toFixed(digits)) + 0,
                printed: rest.value,
              }
            : rest,
        }
      : {}),
  };
  const sources = [whole, ...parts].flatMap((part) => part?.sources ?? []);
  return { ...barsProps(site, { id: wish.id, data, sources }), month };
}

/** The props of the island "chart/bars" for bars that a page has put together itself. */
export function barsProps(
  site: Site,
  {
    id,
    data,
    sources,
  }: {
    /** Starts every id in it. */
    id: string;
    data: BarsData;
    /** The ids of the sources of the figures. */
    sources: readonly string[];
  },
): Undated<BarsIslandProps> {
  return { id, data, sources: [...new Set(sources)].map((source) => sourceForChart(site, source)) };
}
