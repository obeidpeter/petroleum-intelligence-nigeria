// The geometry of the monthly line chart. No page elements, so it can be tested by itself.
import { formatPeriod, monthsBetween } from '../../../shared/periods.ts';
import type { PublishedObservation } from '../../../shared/types.ts';

/** The drawing area, in the units of the SVG view box. */
export const frame = { width: 620, height: 240, left: 60, right: 606, top: 16, bottom: 200 };

/** At least one row, in order of month. */
type Rows = readonly [PublishedObservation, ...PublishedObservation[]];

export const hasRows = (rows: readonly PublishedObservation[]): rows is Rows => rows.length > 0;

export interface ChartScale {
  x: (period: string) => number;
  y: (value: number) => number;
  /** The values with a grid line, from the bottom up. */
  ticks: number[];
}

/** Spaces the months evenly and rounds the value axis to whole steps around the figures. */
export function chartScale(rows: Rows): ChartScale {
  const first = rows[0].period;
  const span = Math.max(1, monthsBetween(first, (rows.at(-1) ?? rows[0]).period));
  const values = rows.map((row) => row.value);
  const low = Math.min(...values);
  const high = Math.max(...values);

  const magnitude = 10 ** Math.floor(Math.log10(Math.max(1, (high - low) / 3)));
  const step = magnitude * Math.ceil(Math.max(1, (high - low) / 4) / magnitude);
  const floor = Math.floor(low / step) * step;
  const ceiling = Math.ceil(high / step) * step + step / 5;
  const ticks = [];
  for (let value = floor; value < ceiling; value += step) ticks.push(value);

  return {
    x: (period) => frame.left + (monthsBetween(first, period) * (frame.right - frame.left)) / span,
    y: (value) => frame.top + ((ceiling - value) * (frame.bottom - frame.top)) / (ceiling - floor),
    ticks,
  };
}

/** Splits the rows where a month is missing, so that the line shows a gap there. */
export function unbrokenRuns(rows: readonly PublishedObservation[]): Rows[] {
  const runs: [PublishedObservation, ...PublishedObservation[]][] = [];
  for (const row of rows) {
    const run = runs.at(-1);
    const previous = run?.at(-1);
    if (run && previous && monthsBetween(previous.period, row.period) <= 1) run.push(row);
    else runs.push([row]);
  }
  return runs;
}

export const linePath = (run: Rows, { x, y }: ChartScale): string =>
  run
    .map((row, index) => {
      const point = `${x(row.period).toFixed(1)} ${y(row.value).toFixed(1)}`;
      return (index === 0 ? 'M' : 'L') + point;
    })
    .join(' ');

/** The line, closed down to the bottom of the chart. */
export const areaPath = (run: Rows, scale: ChartScale): string => {
  const last = run.at(-1) ?? run[0];
  const corner = (row: PublishedObservation) => `L ${scale.x(row.period)} ${frame.bottom}`;
  return `${linePath(run, scale)} ${corner(last)} ${corner(run[0])} Z`;
};

/** The text under each row, or undefined where a label would crowd the next one. */
export function monthLabels(rows: Rows): (string | undefined)[] {
  const last = rows.at(-1) ?? rows[0];
  if (rows[0].period.slice(0, 4) === last.period.slice(0, 4))
    return rows.map((row) => formatPeriod(row.period, 'short').slice(0, 3));
  const interval = Math.ceil(rows.length / 11);
  return rows.map((row, index) =>
    index % interval === 0 ? formatPeriod(row.period, 'short').replace(' 20', ' ’') : undefined,
  );
}
