// Oil and condensate over time.
import type { CoveredMonth } from '../../../shared/coverage.ts';
import { formatPeriod } from '../../../shared/periods.ts';
import { hasFigure } from '../../../shared/shown.ts';
import { courseOf, describeCourse } from '../../../shared/summary.ts';
import type { ChartIslandProps } from '../../components/chart/chart.island.tsx';
import { chartProps } from '../../components/chart/chart-props.ts';
import type { Site } from '../../lib/site.ts';
import { mainMeasure, measuresOf } from './newest.ts';

export interface OilTrend {
  title: string;
  /** What the line shows. */
  sentence: string;
  /** For how final the months are. */
  months: CoveredMonth[];
  chart: ChartIslandProps;
}

export function oilTrend(site: Site): OilTrend {
  const measures = measuresOf(site, [mainMeasure, 'crude']);
  const [main] = measures;
  const first = main?.months.find(hasFigure);
  if (!main || !first) throw new RangeError('There is no figure for oil and condensate');
  const title = `${main.shortName} since ${formatPeriod(first.period)}`;
  return {
    title,
    sentence: describeCourse(courseOf(main)),
    months: main.months.map(({ period, status }) => ({ period, status })),
    chart: chartProps(site, {
      id: 'oil-chart',
      measures: measures.map(({ id }) => id),
      title,
      // It stands below the heading.
      sentence: '',
      from: first.period,
      explore: true,
    }),
  };
}
