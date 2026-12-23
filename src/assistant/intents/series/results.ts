import { formatNumber } from '../../../shared/format.ts';
import { daysInMonth, formatPeriod } from '../../../shared/periods.ts';
import { text, display as displayValue } from '../../common.ts';
import type { Block, Operation } from '../../contract.ts';
import type { Metric, Reading } from './measures.ts';
import { countOf } from './periods.ts';

type Result = { label: string; value: number; unit: string };
export const calc = (label: string, value: number, unit: string, how: string): Block => ({
  type: 'calc',
  label,
  text: how,
  value,
  unit,
});
const stat = (label: string, { value, period, status }: Reading, unit: string): Block => ({
  type: 'stat',
  label,
  value,
  period,
  status,
  unit,
});

function change(before: Result, after: Result): Block[] {
  if (before.unit !== after.unit) return [];
  const diff = after.value - before.value;
  const unit = after.unit === '%' ? 'percentage points' : after.unit;
  const pct = before.value ? (diff / before.value) * 100 : undefined;
  const word = diff > 0 ? 'rose by' : diff < 0 ? 'fell by' : 'changed by';
  const display = pct === undefined ? '' : ` (${formatNumber(Math.abs(pct))}%)`;
  const message = `From ${before.label} to ${after.label}, the figure ${word} ${displayValue(Math.abs(diff), unit)} ${unit}${display}.`;
  return [
    calc('Change', diff, unit, message),
    pct === undefined
      ? text('Relative change', 'A percentage change from zero is undefined.')
      : calc(
          'Relative change',
          pct,
          '%',
          'Difference divided by the earlier value, multiplied by 100.',
        ),
  ];
}

function monthly({ name, unit }: Metric, rows: Reading[]): Block[] {
  if (rows.length <= 2) return rows.map((row) => stat(name, row, unit));
  return [
    {
      type: 'table',
      label: name,
      columns: ['Month', unit, 'Status'],
      rows: rows.map((row) => [formatPeriod(row.period), row.value, row.status]),
    },
  ];
}

function summary(
  metric: Pick<Metric, 'name' | 'unit'>,
  rows: Reading[],
  op: Operation,
): Result & { how: string } {
  const { name, unit } = metric;
  const sum = rows.reduce((total, row) => total + row.value, 0);
  if (op === 'mean')
    return {
      label: name + ' · mean',
      unit,
      value: sum / rows.length,
      how: `Simple mean of ${rows.length} published monthly figures. Each month has the same weight.`,
    };
  if (unit === 'kb/d') {
    const volume = rows.reduce((v, row) => v + (row.value * daysInMonth(row.period)) / 1000, 0);
    return {
      label: name + ' · estimated volume',
      unit: 'million barrels',
      value: volume,
      how: 'For each month, multiply the daily rate in kb/d by the calendar days and divide by 1,000. Add these volumes.',
    };
  }
  if (unit === '%') {
    const num = rows.reduce((total, row) => total + (row.numerator ?? 0), 0);
    const den = rows.reduce((total, row) => total + (row.denominator ?? 0), 0);
    return {
      label: name + ' · whole period',
      unit,
      value: (num / den) * 100,
      how: 'Ratio of total volumes across months with both figures, as a percentage.',
    };
  }
  return {
    label: name + ' · total',
    unit,
    value: sum,
    how: `Sum of ${rows.length} published monthly volumes.`,
  };
}

export const lowest =
  /\b(?:min(?:imum)?|lowest|worst|least|bottom|smallest|trough|weakest|a low(?: point)?)\b/;
export const highest =
  /\b(?:max(?:imum)?|highest|best|peak(?:ed)?|most(?! recent)|top|largest|strongest|greatest|a high(?: point)?)\b/;
const ordinals =
  /\b(\d+(?:st|nd|rd|th)|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth)[ -]+(?:highest|lowest|best|worst|largest|smallest)\b/;
export function ranking(q: string) {
  const nth = countOf(q.match(ordinals)?.[1]);
  const n = countOf(
    q.match(/\b(?:top|bottom|best|worst) (\w+)/)?.[1] ??
      q.match(/\b(\w+) months (?:had|have|with|were)/)?.[1],
  );
  return { nth, n };
}

function extremes(q: string, { name, unit }: Metric, rows: Reading[], op: Operation): Block[] {
  const sorted = [...rows].sort((a, b) => a.value - b.value);
  const low = sorted[0] as Reading,
    high = sorted.at(-1) as Reading;
  if (op === 'difference')
    return [
      stat(name + ' · highest', high, unit),
      stat(name + ' · lowest', low, unit),
      calc(
        'Spread',
        high.value - low.value,
        unit === '%' ? 'percentage points' : unit,
        'Highest minus lowest.',
      ),
    ];
  if (/\bmedian\b/.test(q)) {
    const i = Math.floor(rows.length / 2);
    const middle = sorted[i] as Reading;
    if (rows.length % 2) return [stat(name + ' · median', middle, unit)];
    return [
      calc(
        name + ' · median',
        ((sorted[i - 1] as Reading).value + middle.value) / 2,
        unit,
        'Mean of the two middle monthly values after sorting.',
      ),
    ];
  }
  const ascending = lowest.test(q);
  if (!ascending) sorted.reverse();
  const { n, nth } = ranking(q);
  const top = sorted[0] as Reading;
  const label = ascending ? 'lowest' : 'highest';
  if (op === 'rank') {
    if (nth > rows.length)
      return [text('Ranking unavailable', `Only ${rows.length} months have published figures.`)];
    return sorted
      .slice(nth ? nth - 1 : 0, nth || n || rows.length)
      .map((r, index) => stat(`${name} · ${nth || index + 1} (${label} first)`, r, unit));
  }
  const result = sorted
    .filter((r) => r.value === top.value)
    .map((r) => stat(`${name} · ${label}`, r, unit));
  if (/\b(?:mean|average|avg)\b/.test(q)) {
    const mean = summary({ name, unit }, rows, 'mean');
    result.push(
      calc(mean.label, mean.value, unit, mean.how),
      calc(
        'Distance from mean',
        Math.abs(mean.value - top.value),
        unit === '%' ? 'percentage points' : unit,
        `The ${label} month is ${ascending ? 'below' : 'above'} the simple mean by this amount.`,
      ),
    );
  }
  return result;
}

export function results(
  q: string,
  metric: Metric,
  rows: Reading[],
  operation: Operation,
  groups?: string[][],
): Block[] {
  if (!rows.length) return [];
  const { unit, name } = metric;
  const start = rows[0] as Reading,
    end = rows.at(-1) as Reading;
  const blocks: Block[] = [];
  if (groups && (operation === 'mean' || operation === 'sum')) {
    const parts: Result[] = [];
    for (const months of groups) {
      const matching = rows.filter((r) => months.includes(r.period));
      if (!matching.length) continue;
      const part = summary(metric, matching, operation);
      const label = `${formatPeriod(months[0] as string, 'short')} – ${formatPeriod(months.at(-1) as string, 'short')}`;
      const full = matching.length === months.length;
      if (full) parts.push({ ...part, label });
      blocks.push(
        calc(
          part.label + ' · ' + label + (full ? '' : ' (partial)'),
          part.value,
          part.unit,
          part.how,
        ),
      );
    }
    if (parts.length < groups.length) {
      blocks.push(
        text(
          'Coverage',
          'Only periods with all months published can be compared or ranked. Any partial result uses the published months alone.',
        ),
      );
    }
    if (parts.length < 2) return blocks;
    if (parts.length === 2 && groups.length === 2)
      blocks.push(...change(parts[0] as Result, parts[1] as Result));
    if (highest.test(q) || lowest.test(q)) {
      const best = parts.reduce((a, b) =>
        (lowest.test(q) ? a.value < b.value : a.value > b.value) ? a : b,
      );
      blocks.push(text(lowest.test(q) ? 'Lowest' : 'Highest', best.label));
    }
    return blocks;
  }
  if (['max', 'min', 'rank', 'difference'].includes(operation))
    return extremes(q, metric, rows, operation);
  if (
    operation === 'mean' ||
    operation === 'sum' ||
    (operation === 'share' &&
      rows.length > 1 &&
      !/\b(?:monthly|each month|every month|by month|per month)\b/.test(q))
  ) {
    const result = summary(metric, rows, operation);
    blocks.push(calc(result.label, result.value, result.unit, result.how));
    if (operation === 'sum' && unit === 'kb/d' && rows.length === 1 && /\bbarrels?\b/.test(q))
      blocks.push(stat(name, start, unit));
    if (/\b(?:chart|monthly|month.by.month|by month|each month|per month)\b/.test(q)) {
      if (operation === 'sum' && unit === 'kb/d') {
        const volumes = rows.map((row) => ({
          ...row,
          value: (row.value * daysInMonth(row.period)) / 1000,
          status: 'estimated from ' + row.status + ' data',
        }));
        blocks.push(...monthly({ ...metric, unit: result.unit }, volumes));
      } else blocks.push(...monthly(metric, rows));
    }
    return blocks;
  }
  blocks.push(...monthly(metric, rows));
  if (rows.length > 1 && (operation === 'trend' || operation === 'compare')) {
    blocks.push(
      ...change(
        { label: formatPeriod(start.period), value: start.value, unit },
        { label: formatPeriod(end.period), value: end.value, unit },
      ),
    );
  }
  return blocks;
}

/** Apply limits only in the same unit as the displayed observations. */
export const threshold =
  /\b(above|below|over|under|broke|breaks?|surpass(?:ed|es)?|exceed(?:ed|s)?|higher than|lower than|more than|less than) ([\d,]+(?:\.\d+)?)\s*(kb\/d|mmscf|barrels per day|million (?:barrels (?:per|a) day|b\/d|bpd)|mb\/d|mbpd|bpd|bscf|percent|%)(?![a-z])/;
export function testLimit(q: string, metric: Metric, rows: Reading[]): Block[] {
  const limit = q.match(threshold);
  if (!limit || !rows.length) return [];
  const [, direction = '', number = '', unit = ''] = limit;
  const requested = /^million|^mb/.test(unit)
    ? 'million barrels per day'
    : unit === 'percent'
      ? '%'
      : unit === 'bpd'
        ? 'barrels per day'
        : unit;
  const value = Number(number.replaceAll(',', ''));
  if (!Number.isFinite(value) || metric.unit.toLowerCase() !== requested)
    return [text('Threshold', 'The threshold cannot be checked in this unit.')];
  const low = /below|under|lower|less/.test(direction);
  // A conversion can shift the final binary digit at an exact threshold.
  const matched = rows.filter((row) => {
    const tolerance = Number.EPSILON * 4 * Math.max(1, Math.abs(value), Math.abs(row.value));
    return low ? row.value < value - tolerance : row.value > value + tolerance;
  });
  if (rows.length === 1 && rows[0])
    return [
      text(
        'Threshold',
        (matched.length ? 'Yes. ' : 'No. ') +
          formatPeriod(rows[0].period) +
          ' recorded ' +
          displayValue(rows[0].value, metric.unit) +
          ' ' +
          metric.unit +
          '. The requested test was ' +
          (low ? 'below ' : 'above ') +
          displayValue(value, metric.unit) +
          ' ' +
          metric.unit +
          '.',
      ),
    ];
  const months =
    matched.length && matched.length < rows.length
      ? ' ' + matched.map((row) => formatPeriod(row.period)).join(', ') + '.'
      : '';
  return [
    text(
      'Threshold',
      `${matched.length} of ${rows.length} published months were ${low ? 'below' : 'above'} ${displayValue(value, metric.unit)} ${metric.unit}.${months}`,
    ),
  ];
}
