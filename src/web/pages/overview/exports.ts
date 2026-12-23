// The text of the files the overview offers for download.
import { toCsv } from '../../../shared/csv.ts';
import { formatNumber } from '../../../shared/format.ts';
import { formatPeriod } from '../../../shared/periods.ts';
import type { Dataset, Metric, Source } from '../../../shared/types.ts';
import type { Pair } from '../../lib/comparison.ts';
import { sourceFor } from '../../lib/records.ts';

/** "Oct 2026 to Nov 2026 · +54.08 kb/d (+3.25%)" */
export function comparisonSummary(metric: Metric, { start, end }: Pair): string {
  const signed = (value: number) => (value > 0 ? '+' : '') + formatNumber(value);
  const change = end.value - start.value;
  const share = start.value
    ? `${signed((change / start.value) * 100)}%`
    : 'Percentage unavailable from a zero baseline';
  const months = [start, end].map((row) => formatPeriod(row.period, 'short')).join(' to ');
  return `${months} · ${signed(change)} ${metric.unit} (${share})`;
}

/** The sources of the two figures, and what those sources leave out. */
export function comparisonEvidence(
  dataset: Dataset,
  metric: Metric,
  { start, end }: Pair,
): { sources: Source[]; gaps: string } {
  const sources = [...new Set([start, end].map((row) => sourceFor(dataset, metric, row)))];
  return { sources, gaps: [...new Set(sources.map((source) => source.gaps))].join(' ') };
}

export function briefingText(dataset: Dataset, metric: Metric, pair: Pair): string {
  const { sources, gaps } = comparisonEvidence(dataset, metric, pair);
  const [start, end] = [pair.start, pair.end].map((row) => formatNumber(row.value));
  return [
    metric.name,
    comparisonSummary(metric, pair),
    '',
    `Reported values: ${start} and ${end} ${metric.unit}.`,
    metric.description,
    gaps,
    ...sources.flatMap((source) => [source.title, source.url]),
    '',
  ].join('\n');
}

/** Every month of the series, with its source and method in each row. */
export function seriesCsv(dataset: Dataset, metric: Metric, { start, end }: Pair): string {
  const columns = [
    'metric',
    'period',
    'geography',
    'value',
    'unit',
    'status',
    'selected_for_comparison',
    'source_publisher',
    'source_url',
    'source_publication',
    'source_reporting_period',
    'method',
    'gaps',
    'reuse',
    'refresh_frequency',
    'revision_note',
  ];
  const rows = metric.rows.map((row) => {
    const source = sourceFor(dataset, metric, row);
    return [
      metric.name,
      row.period,
      metric.geography,
      row.value,
      metric.unit,
      row.status,
      row.period === start.period || row.period === end.period,
      source.publisher,
      source.url,
      source.published,
      source.period,
      source.method,
      source.gaps,
      source.reuse,
      source.frequency,
      row.revisionNote,
    ];
  });
  return toCsv([columns, ...rows]);
}
