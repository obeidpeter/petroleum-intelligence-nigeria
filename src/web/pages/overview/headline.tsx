import { formatNumber } from '../../../shared/format.ts';
import { formatPeriod } from '../../../shared/periods.ts';
import type { Dataset, PublishedObservation } from '../../../shared/types.ts';
import { headlineQuantity, isDailyRate } from '../../../shared/units.ts';
import { ExternalLink } from '../../components/external-link/external-link.tsx';
import { Icon, type IconName } from '../../components/icon/icon.tsx';
import { latestFigures, metricById, sourceFor } from '../../lib/records.ts';
import './headline.css';

interface HeadlineProps {
  dataset: Dataset;
  /** The id of the series. */
  id: string;
  label: string;
  icon: IconName;
}

/** The latest figure of a series and its change from the figure before. */
export function Headline({ dataset, id, label, icon }: HeadlineProps) {
  const metric = metricById(dataset, id);
  const { previous, latest } = latestFigures(metric);
  const headline = (row: PublishedObservation) =>
    headlineQuantity({ value: row.value, unit: metric.unit }, row.period);
  const { value, unit } = headline(latest);
  const change =
    previous !== latest && previous.value ? (value / headline(previous).value - 1) * 100 : null;
  return (
    <article class="card metric">
      <div class="metric-head">
        <Icon name={icon} class="metric-icon" />
        {label}
      </div>
      <div class="metric-value">
        {formatNumber(value, 3)} <span>{unit}</span>
      </div>
      <div class="metric-foot">
        <span>
          {formatPeriod(latest.period, 'short')} · {latest.status}
        </span>
        {change !== null && (
          <span class={change < 0 ? 'negative' : 'positive'}>
            {change > 0 && '+'}
            {formatNumber(change)}% MoM
          </span>
        )}
      </div>
      <div class="metric-foot">
        <ExternalLink href={sourceFor(dataset, metric, latest).url}>NUPRC source</ExternalLink>
        {!isDailyRate(metric.unit) && ' · daily average calculated'}
      </div>
    </article>
  );
}
