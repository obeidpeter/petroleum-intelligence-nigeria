import { isPublished } from '../../../shared/observation.ts';
import { formatPeriod } from '../../../shared/periods.ts';
import type { Dataset } from '../../../shared/types.ts';
import { comparedFigures, comparison, type Comparison } from '../../lib/comparison.ts';
import { useMemory } from '../../lib/memory.ts';
import { metricById } from '../../lib/records.ts';
import { TrendFigures } from './trend-figures.tsx';
import './trend.css';

/** The chart with the choices above it and the figures below. */
export function Trend({ dataset }: { dataset: Dataset }) {
  const [choice, update] = useMemory(comparison);
  const metric = metricById(dataset, choice.metric);
  const pair = comparedFigures(metric, choice);
  // Another choice closes the briefing, which was written for the one before.
  const choose = (changes: Partial<Comparison>) => update({ ...changes, briefing: false });
  const months = metric.rows.filter(isPublished).map(({ period }) => (
    <option key={period} value={period}>
      {formatPeriod(period, 'short')}
    </option>
  ));
  return (
    <section class="card pad" aria-labelledby="trend-title">
      <div class="card-head">
        <div>
          <h2 id="trend-title">Production and domestic supply</h2>
          <p>National monthly series from NUPRC.</p>
        </div>
        <span class="tag">Nigeria</span>
      </div>
      <div class="controls">
        <div class="field">
          <label for="metric">Measure</label>
          <select
            id="metric"
            value={choice.metric}
            onChange={(event) =>
              // Without months, the two latest of the new series are compared.
              choose({ metric: event.currentTarget.value, start: undefined, end: undefined })
            }
          >
            {Object.entries(dataset.metrics).map(([id, { name }]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </div>
        <div class="field">
          <label for="from">Compare from</label>
          <select
            id="from"
            value={pair.start.period}
            onChange={(event) => choose({ start: event.currentTarget.value })}
          >
            {months}
          </select>
        </div>
        <div class="field">
          <label for="to">Compare to</label>
          <select
            id="to"
            value={pair.end.period}
            onChange={(event) => choose({ end: event.currentTarget.value })}
          >
            {months}
          </select>
        </div>
        <div class="field">
          <label for="geography">Geography</label>
          <select
            id="geography"
            value={choice.geography}
            onChange={(event) =>
              choose({ geography: event.currentTarget.value === 'state' ? 'state' : 'Nigeria' })
            }
          >
            <option value="Nigeria">Nigeria</option>
            <option value="state">State level</option>
          </select>
        </div>
      </div>
      {choice.geography === 'Nigeria' ? (
        <TrendFigures
          dataset={dataset}
          id={choice.metric}
          pair={pair}
          briefing={choice.briefing}
          onBriefing={(briefing) => update({ briefing })}
        />
      ) : (
        <div class="brief-box" role="status">
          <strong>Comparable state data is unavailable</strong>
          <p>
            Choose Nigeria to compare the official series. The atlas shows selected assets with
            provenance and geography.
          </p>
          <a href="#atlas">Explore infrastructure by location</a>
        </div>
      )}
    </section>
  );
}
