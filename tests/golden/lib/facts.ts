import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { PeriodRule, ValueRule } from './types.ts';

export interface Measure {
  unit: string;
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
    all[id] = { unit: unit ?? a.unit, values };
  }
  return all;
}

/** The only place in the golden suite that knows how data/ is laid out. */
export function readFacts(folder: string): Facts {
  const read = (name: string): unknown =>
    JSON.parse(readFileSync(join(folder, `${name}.json`), 'utf8'));

  const { metrics } = read('series') as {
    metrics: Record<string, { unit: string; rows: { period: string; value: number | null }[] }>;
  };
  const measures: Record<string, Measure> = {};
  for (const [id, { unit, rows }] of Object.entries(metrics))
    measures[id] = {
      unit,
      values: new Map(rows.flatMap((row) => (row.value === null ? [] : [[row.period, row.value]]))),
    };

  // The cases name one file per business route. Until data/ has them, build them from founders.json.
  type Range = [low: number, high: number];
  const { routes } = read('founders') as {
    routes: {
      id: string;
      startup_ngn: Range;
      working_capital_ngn: Range;
      startup_items_m_ngn: [name: string, low: number, high: number][];
    }[];
  };
  const range = ([low, high]: Range) => ({ low, high });
  const routeFiles = new Map(
    routes.map((route) => [
      `routes/${route.id}`,
      {
        startup: range(route.startup_ngn),
        workingCapital: range(route.working_capital_ngn),
        costs: route.startup_items_m_ngn.map(([, low, high]) => range([low * 1e6, high * 1e6])),
      },
    ]),
  );
  return { measures: withDerived(measures), file: (name) => routeFiles.get(name) ?? read(name) };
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

export function evaluate(rule: ValueRule, facts: Facts): number {
  switch (rule.fn) {
    case 'value':
      return [...figures(rule.period, rule.measure, facts).values()][0] as number;
    case 'max':
      return Math.max(...figures(rule.over, rule.measure, facts).values());
    case 'min':
      return Math.min(...figures(rule.over, rule.measure, facts).values());
    case 'mean':
    case 'sum': {
      const values = [...figures(rule.over, rule.measure, facts).values()];
      const sum = values.reduce((total, value) => total + value, 0);
      return rule.fn === 'mean' ? sum / values.length : sum;
    }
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
      const [year, month] = rule.period.split('-').map(Number) as [number, number];
      const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
      return (evaluate(rule.of, facts) / days) * (rule.by ?? 1);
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
