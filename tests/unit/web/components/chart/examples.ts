// A small measure for the tests of the chart. The figures are made up and easy to work out by hand.
import type { MeasureMonth, MonthStatus } from '../../../../../src/shared/measures.ts';
import { addMonths } from '../../../../../src/shared/periods.ts';
import {
  toChartMeasures,
  type Charted,
  type ChartMeasure,
} from '../../../../../src/web/components/chart/figures.ts';

/** A figure, a figure with its status, or only the status of a month that has none. */
type Month = number | [number, MonthStatus] | MonthStatus;

export const monthsFrom = (start: string, months: readonly Month[], source = 'a'): MeasureMonth[] =>
  months.map((month, index) => {
    const period = addMonths(start, index);
    if (typeof month === 'string') return { period, value: null, status: month, sources: [source] };
    const [value, status] = typeof month === 'number' ? [month, 'reported' as const] : month;
    return { period, value, status, sources: [source] };
  });

export const example = (
  id: string,
  months: readonly MeasureMonth[],
  more: Partial<Charted> = {},
): Charted => ({ id, name: id, shortName: id, unit: 'kb/d', digits: 1, months, ...more });

/** One measure for a chart. */
export const charted = (...args: Parameters<typeof example>): ChartMeasure =>
  toChartMeasures([example(...args)])[0] as ChartMeasure;

/** Six pixels for a letter, which is close to the text of an axis. */
export const textWidth = (text: string): number => text.length * 6;
