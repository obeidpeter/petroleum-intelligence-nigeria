import { readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import type { PeriodRule, ValueRule } from './types.ts';

export interface Measure {
  unit: string;
  /** "rate" for a daily average, "volume" for the amount of a whole month, and so on. */
  quantity: string;
  /** Published figures by month, in order. */
  values: Map<string, number>;
}

export interface Facts {
  measures: Record<string, Measure>;
  /** Reads the file data/<name>.json for a "data" rule. */
  file(name: string): unknown;
}

const derived: [id: string, from: string, other: string, unit: string | undefined][] = [
  ['condensate', 'combined', 'crude', undefined],
  ['condensate-share', 'condensate', 'combined', '%'],
  ['domestic-share', 'domestic', 'gas', '%'],
  ['gas-flared-share', 'gas-flared', 'gas', '%'],
  ['gas-utilised-share', 'gas-utilised', 'gas', '%'],
];

/** Adds the derived measures whose inputs exist. A share is in percent, others are differences. */
export function withDerived(measures: Record<string, Measure>): Record<string, Measure> {
  const all = { ...measures };
  for (const [id, from, other, unit] of derived) {
    const [a, b] = [all[from], all[other]];
    if (!a || !b) continue;
    const values = new Map<string, number>();
    for (const [period, value] of a.values) {
      const second = b.values.get(period);
      if (second !== undefined)
        values.set(period, unit === '%' ? (value / second) * 100 : value - second);
    }
    all[id] = { unit: unit ?? a.unit, quantity: unit ? 'share' : a.quantity, values };
  }
  return all;
}

/**
 * The only place in the golden suite that knows how data/ is laid out. An assistant that is asked
 * about some months only is graded on those.
 */
export function readFacts(
  folder: string,
  isAsked: (series: string, period: string) => boolean = () => true,
): Facts {
  const read = (name: string): unknown =>
    JSON.parse(readFileSync(join(folder, `${name}.json`), 'utf8'));

  const measures: Record<string, Measure> = {};
  for (const file of readdirSync(join(folder, 'series'))) {
    const { id, unit, quantity, observations } = read(`series/${basename(file, '.json')}`) as {
      id: string;
      unit: string;
      quantity: string;
      observations: { period: string; value: number | null }[];
    };
    const published = observations.filter((row) => row.value !== null && isAsked(id, row.period));
    measures[id] = {
      unit,
      quantity,
      values: new Map(published.map((row) => [row.period, row.value as number])),
    };
  }
  return { measures: withDerived(measures), file: read };
}

const measureOf = (facts: Facts, id: string): Measure => {
  const measure = Object.hasOwn(facts.measures, id) ? facts.measures[id] : undefined;
  if (!measure) throw new Error(`data/ holds no measure "${id}"`);
  return measure;
};

/** The months a rule means, sorted. A span holds published months only. */
export function resolvePeriods(rule: PeriodRule, id: string, facts: Facts): string[] {
  if (Array.isArray(rule)) return rule.toSorted();
  if (typeof rule === 'string' && rule !== 'latest' && rule !== 'previous') {
    if (!/^\d{4}-\d{2}$/.test(rule)) throw new Error(`unknown period rule "${rule}"`);
    return [rule];
  }
  const months = [...measureOf(facts, id).values.keys()];
  if (rule === 'latest') return months.slice(-1);
  if (rule === 'previous') return months.slice(-2, -1);
  if ('from' in rule)
    return months.filter(
      (month) => month >= rule.from && (rule.to === 'latest' || month <= rule.to),
    );
  if ('year' in rule) return months.filter((month) => month.startsWith(`${rule.year}-`));
  if ('lastN' in rule) return months.slice(-rule.lastN);
  if ('quarter' in rule)
    return months.filter(
      (month) => `${month.slice(0, 4)}-Q${Math.ceil(Number(month.slice(5)) / 3)}` === rule.quarter,
    );
  throw new Error(`unknown period rule ${JSON.stringify(rule)}`);
}

/** The figure for each month of a rule. Throws when there is none, because the case is broken. */
export function figures(rule: PeriodRule, id: string, facts: Facts): Map<string, number> {
  const { values } = measureOf(facts, id);
  const months = resolvePeriods(rule, id, facts);
  if (!months.length) throw new Error(`${id} has no figures for ${JSON.stringify(rule)}`);
  return new Map(
    months.map((month) => {
      const value = values.get(month);
      if (value === undefined) throw new Error(`${id} has no figure for ${month}`);
      return [month, value];
    }),
  );
}

function daysIn(period: string): number {
  const [year, month] = period.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function evaluate(rule: ValueRule, facts: Facts): number {
  switch (rule.fn) {
    case 'value':
      return [...figures(rule.period, rule.measure, facts).values()][0] as number;
    case 'max':
      return Math.max(...figures(rule.over, rule.measure, facts).values());
    case 'min':
      return Math.min(...figures(rule.over, rule.measure, facts).values());
    case 'mean': {
      // The average of a daily rate is the whole volume over all days, so longer months count more.
      const { quantity } = measureOf(facts, rule.measure);
      const months = [...figures(rule.over, rule.measure, facts)].map(([month, value]) => ({
        value,
        weight: quantity === 'rate' ? daysIn(month) : 1,
      }));
      return (
        months.reduce((total, { value, weight }) => total + value * weight, 0) /
        months.reduce((total, { weight }) => total + weight, 0)
      );
    }
    case 'sum':
      return [...figures(rule.over, rule.measure, facts).values()].reduce(
        (total, value) => total + value,
        0,
      );
    case 'nth': {
      const values = [...figures(rule.over, rule.measure, facts).values()].sort((a, b) =>
        rule.order === 'desc' ? b - a : a - b,
      );
      const value = values[rule.n - 1];
      if (value === undefined)
        throw new Error(`${rule.measure} has ${values.length} figures, so no number ${rule.n}`);
      return value;
    }
    case 'diff':
      return evaluate(rule.a, facts) - evaluate(rule.b, facts);
    case 'ratio':
      return (evaluate(rule.a, facts) / evaluate(rule.b, facts)) * (rule.percent ? 100 : 1);
    case 'scale':
      return evaluate(rule.of, facts) * rule.by;
    case 'perDay': {
      if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(rule.period))
        throw new Error(`perDay needs a month, not "${rule.period}"`);
      return (evaluate(rule.of, facts) / daysIn(rule.period)) * (rule.by ?? 1);
    }
    case 'data': {
      const value = rule.path
        .split('.')
        .reduce<unknown>(
          (item, key) => (item as Record<string, unknown> | undefined)?.[key],
          facts.file(rule.file),
        );
      if (typeof value !== 'number')
        throw new Error(`data/${rule.file}.json has no number at ${rule.path}`);
      return value;
    }
    case 'literal':
      return rule.value;
    default:
      throw new Error(`unknown value rule ${JSON.stringify(rule)}`);
  }
}
