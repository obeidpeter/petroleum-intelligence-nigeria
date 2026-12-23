import { formatNumber } from '../../../shared/format.ts';
import { isPublished } from '../../../shared/observation.ts';
import { formatPeriod } from '../../../shared/periods.ts';
import type { Metric } from '../../../shared/types.ts';
import {
  areaPath,
  chartScale,
  frame,
  hasRows,
  linePath,
  monthLabels,
  unbrokenRuns,
} from './scale.ts';
import './series-chart.css';

interface SeriesChartProps {
  metric: Metric;
  /** The months to mark. */
  start?: string | undefined;
  end?: string | undefined;
}

/** A line chart of the published months. The page around it must also give the values as text. */
export function SeriesChart({ metric, start, end }: SeriesChartProps) {
  const rows = metric.rows.filter(isPublished);
  if (!hasRows(rows)) return null;
  const scale = chartScale(rows);
  const labels = monthLabels(rows);
  return (
    <div class="chart-frame">
      <svg
        viewBox={`0 0 ${frame.width} ${frame.height}`}
        role="img"
        aria-label={`${metric.name} monthly line chart. See the values below for each reported month.`}
      >
        <defs>
          <linearGradient id="chart-fill" x2="0" y2="1">
            <stop stop-color="#8bd0b0" stop-opacity=".38" />
            <stop offset="1" stop-color="#dff4eb" stop-opacity=".35" />
          </linearGradient>
        </defs>
        {scale.ticks.map((value) => (
          <g key={value}>
            <line
              class="chart-grid"
              x1={frame.left}
              x2={frame.right}
              y1={scale.y(value)}
              y2={scale.y(value)}
            />
            <text x={frame.left - 9} y={scale.y(value) + 4} text-anchor="end">
              {formatNumber(value, 0)}
            </text>
          </g>
        ))}
        <line class="axis" x1={frame.left} x2={frame.right} y1={frame.bottom} y2={frame.bottom} />
        {unbrokenRuns(rows).map((run) => (
          <g key={run[0].period}>
            <path class="chart-area" d={areaPath(run, scale)} />
            <path class="chart-line" d={linePath(run, scale)} />
          </g>
        ))}
        {rows.map((row, index) => {
          const isStart = row.period === start;
          const picked = isStart || row.period === end;
          const x = scale.x(row.period);
          const y = scale.y(row.value);
          return (
            <g key={row.period}>
              {picked && <line class="compare-line" x1={x} x2={x} y1={y} y2={frame.bottom} />}
              <circle
                class={
                  (picked ? 'compare-dot' : 'historic-dot') +
                  (isStart && start !== end ? ' chart-start' : '')
                }
                cx={x}
                cy={y}
                r={picked ? 5.5 : 2.8}
              >
                <title>
                  {`${formatPeriod(row.period, 'short')} · ${formatNumber(row.value)} ${metric.unit} · ${row.status}`}
                </title>
              </circle>
              {labels[index] && (
                <text
                  class={picked ? 'chart-selected' : undefined}
                  x={x}
                  y={frame.height - 14}
                  text-anchor="middle"
                >
                  {labels[index]}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
