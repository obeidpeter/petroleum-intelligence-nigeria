import { isPeriod } from '../shared/periods.ts';
import type { Data } from './load.ts';

/** The data files hold something the site must not publish. The message lists every problem. */
export class DataError extends Error {
  readonly problems: string[];
  constructor(problems: string[]) {
    super(['The data is not valid:', ...problems.map((problem) => `  - ${problem}`)].join('\n'));
    this.name = 'DataError';
    this.problems = problems;
  }
}

/** Throws a DataError unless the figures and references agree with each other. */
export function validate({ dataset, boundaries }: Data): void {
  const { checkedOn, metrics, sources, founders, gis } = dataset;
  const problems: string[] = [];
  const check = (valid: boolean, problem: string) => {
    if (!valid) problems.push(problem);
  };

  check(
    /^\d{4}-\d{2}-\d{2}$/.test(checkedOn),
    `series.json: checkedOn "${checkedOn}" is not a date (YYYY-MM-DD)`,
  );
  for (const [id, metric] of Object.entries(metrics)) {
    const series = `series.json, ${id}`;
    check(Object.hasOwn(sources, metric.source), `${series}: unknown source "${metric.source}"`);
    check(Boolean(metric.unit), `${series}: no unit`);
    check(
      metric.geography === 'Nigeria',
      `${series}: geography is "${metric.geography}", not "Nigeria"`,
    );
    const seen = new Set<string>();
    let previous = '';
    for (const { period, status, value, source } of metric.rows) {
      const row = `${series}, ${period}`;
      check(isPeriod(period), `${row}: the period is not a month (YYYY-MM)`);
      check(!seen.has(period), `${row}: the month appears twice`);
      check(period >= previous, `${row}: the months are not in order`);
      seen.add(period);
      previous = period;
      check(
        ['reported', 'provisional', 'revised', 'missing'].includes(status),
        `${row}: unknown status "${status}"`,
      );
      check(
        status === 'missing' ? value === null : Number.isFinite(value) && Number(value) >= 0,
        `${row}: value ${value} does not fit status "${status}"`,
      );
      check(!source || Object.hasOwn(sources, source), `${row}: unknown source "${source}"`);
    }
  }
  for (const [part, whole] of [
    ['crude', 'combined'],
    ['domestic', 'gas'],
  ] as const) {
    const partRows = metrics[part]?.rows;
    const wholeRows = metrics[whole]?.rows;
    if (!partRows || !wholeRows) {
      check(false, `series.json: the site needs both "${part}" and "${whole}"`);
      continue;
    }
    for (const { period, value } of partRows) {
      const total = wholeRows.find((row) => row.period === period)?.value;
      check(
        value === null || total == null || total >= value,
        `series.json, ${period}: ${part} (${value}) is larger than ${whole} (${total}), which includes it`,
      );
    }
  }

  check(
    boundaries.features.length === gis.boundary.unitCount,
    `gis.json: unitCount is ${gis.boundary.unitCount}, but the boundary file has ${boundaries.features.length} areas`,
  );
  for (const asset of gis.assets) {
    check(
      gis.layers.some((layer) => layer.id === asset.layer),
      `gis.json, ${asset.id}: unknown layer "${asset.layer}"`,
    );
    check(
      /^https:\/\//.test(asset.url),
      `gis.json, ${asset.id}: "${asset.url}" is not an https address`,
    );
  }
  check(
    founders.routes.length === 3,
    `founders.json: expected 3 routes, found ${founders.routes.length}`,
  );
  for (const route of founders.routes)
    for (const id of route.source_ids)
      check(
        Object.hasOwn(founders.sources, id),
        `founders.json, ${route.id}: unknown source "${id}"`,
      );

  if (problems.length) throw new DataError(problems);
}
