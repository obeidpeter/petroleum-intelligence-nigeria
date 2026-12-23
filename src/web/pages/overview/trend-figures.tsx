import { Fragment } from 'preact';
import { formatNumber } from '../../../shared/format.ts';
import { isPublished } from '../../../shared/observation.ts';
import { formatPeriod } from '../../../shared/periods.ts';
import type { Dataset, Metric } from '../../../shared/types.ts';
import { SeriesChart } from '../../components/chart/series-chart.tsx';
import { ExternalLink } from '../../components/external-link/external-link.tsx';
import { Icon } from '../../components/icon/icon.tsx';
import { DataTable } from '../../components/table/data-table.tsx';
import type { Pair } from '../../lib/comparison.ts';
import { download } from '../../lib/download.ts';
import { metricById, sourceFor } from '../../lib/records.ts';
import { briefingText, comparisonEvidence, comparisonSummary, seriesCsv } from './exports.ts';
import './trend-figures.css';

interface TrendFiguresProps {
  dataset: Dataset;
  /** The id of the series. */
  id: string;
  pair: Pair;
  briefing: boolean;
  onBriefing: (show: boolean) => void;
}

/** The chart, what changed between the two months, the downloads and the table of values. */
export function TrendFigures({ dataset, id, pair, briefing, onBriefing }: TrendFiguresProps) {
  const metric = metricById(dataset, id);
  const { start, end } = pair;
  const published = metric.rows.filter(isPublished);
  const sources = [...new Set(published.map((row) => sourceFor(dataset, metric, row)))];
  return (
    <>
      <SeriesChart metric={metric} start={start.period} end={end.period} />
      <div class="chart-note" role="status">
        <Icon name="info" />
        <span>{comparisonSummary(metric, pair)}</span>
      </div>
      <p class="chart-source">
        {metric.unit} ·{' '}
        {sources.map((source, index) => (
          <Fragment key={source.url}>
            {index > 0 && ' · '}
            <ExternalLink href={source.url}>NUPRC source report</ExternalLink> ({source.period})
          </Fragment>
        ))}
      </p>
      <div class="actions">
        <button
          type="button"
          class="button"
          onClick={() =>
            download(
              `petroleum-${id}.csv`,
              seriesCsv(dataset, metric, pair),
              'text/csv;charset=utf-8',
            )
          }
        >
          <Icon name="download" />
          Export chart CSV
        </button>
        <button
          type="button"
          class="button"
          aria-pressed={briefing}
          onClick={(event) => {
            onBriefing(!briefing);
            // Safari does not focus a button when it is clicked.
            event.currentTarget.focus();
          }}
        >
          <Icon name="file" />
          {briefing ? 'Hide briefing' : 'Generate briefing'}
        </button>
      </div>
      {briefing && <Briefing dataset={dataset} metric={metric} pair={pair} />}
      {/* The key closes the values again after every change above them. */}
      <details key={[id, start.period, end.period, briefing].join()} class="text-details">
        <summary>Definitions, reporting status and values</summary>
        <p class="small">
          {metric.description} {sources.map((source) => source.gaps).join(' ')}
        </p>
        <DataTable columns={['Period', `Value (${metric.unit})`, 'Status']}>
          {metric.rows.map((row) => (
            <tr key={row.period}>
              <td>{formatPeriod(row.period, 'short')}</td>
              <td>{row.value === null ? 'Unavailable' : formatNumber(row.value)}</td>
              <td>{row.status}</td>
            </tr>
          ))}
        </DataTable>
      </details>
    </>
  );
}

function Briefing({ dataset, metric, pair }: { dataset: Dataset; metric: Metric; pair: Pair }) {
  const { sources, gaps } = comparisonEvidence(dataset, metric, pair);
  return (
    <div class="brief-box">
      <strong>Briefing · {metric.name}</strong>
      <p>
        {comparisonSummary(metric, pair)}. The reported figures were{' '}
        {formatNumber(pair.start.value)} and {formatNumber(pair.end.value)} {metric.unit},
        respectively.
      </p>
      <p>
        {metric.description} {gaps}
      </p>
      <p>
        {sources.map((source, index) => (
          <Fragment key={source.url}>
            {index > 0 && ' · '}
            <ExternalLink href={source.url}>{source.title}</ExternalLink>
          </Fragment>
        ))}
      </p>
      <button
        class="text-button"
        type="button"
        onClick={() =>
          download(
            'petroleum-briefing.txt',
            briefingText(dataset, metric, pair),
            'text/plain;charset=utf-8',
          )
        }
      >
        Download briefing
      </button>
    </div>
  );
}
