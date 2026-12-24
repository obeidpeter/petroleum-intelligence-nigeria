// The summaries of the real measures against the files in data/, worked out a second time in another
// way: one figure for each day of the calendar instead of a weight for each month.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { siteData } from '../../../src/data/dataset.ts';
import { loadData } from '../../../src/data/load.ts';
import { breakDown } from '../../../src/shared/parts.ts';
import { shownMeasures, type ShownMeasure } from '../../../src/shared/shown.ts';
import { describeCourse, summarise } from '../../../src/shared/summary.ts';
import type { Entity } from '../../../src/shared/types.ts';

const folder = fileURLToPath(new URL('../../../data', import.meta.url));
const all = shownMeasures(siteData(await loadData(folder)));

const open = (id: string) =>
  JSON.parse(readFileSync(`${folder}/series/${id}.json`, 'utf8')) as Entity.Series;

/** The published figures of a series by month, straight from its file. */
const read = (id: string): Map<string, number> =>
  new Map(
    open(id).observations.flatMap(({ period, value }) => (value === null ? [] : [[period, value]])),
  );

/** How many days a month has, by counting them. */
function countDays(period: string): number {
  let days = 0;
  const day = new Date(`${period}-01T00:00:00Z`);
  while (day.toISOString().startsWith(period)) {
    days++;
    day.setUTCDate(day.getUTCDate() + 1);
  }
  return days;
}

/** How many of the unit of the pages one of the publisher is, for the units that differ. */
const perPrinted: Readonly<Record<string, number>> = {
  'mb/d': 1000,
  'billion cubic feet a day': 1,
};
function factorOf({ id, printed }: ShownMeasure): number {
  const factor = printed ? perPrinted[printed.unit] : 1;
  assert.ok(factor, `${id}: ${printed?.unit}`);
  return factor;
}

/** The figures of a measure as pages show them, and what it takes to average them. */
function workOut(measure: ShownMeasure): Map<string, number> {
  const { id, formula, published } = measure;
  if (!formula) {
    const values = read(id);
    if (!published) {
      const factor = factorOf(measure);
      return new Map([...values].map(([period, value]) => [period, value * factor]));
    }
    const { divisor } = open(id).display;
    return new Map(
      [...values].map(([period, value]) => [period, value / divisor / countDays(period)]),
    );
  }
  const [first, second] =
    formula.kind === 'share'
      ? [amounts(formula.part), amounts(formula.whole)]
      : [amounts(formula.from), amounts(formula.minus)];
  return new Map(
    [...first].flatMap(([period, a]) => {
      const b = second.get(period);
      if (b === undefined) return [];
      return [[period, formula.kind === 'share' ? (100 * a) / b : a - b] as const];
    }),
  );
}

/** The published figures of a series, or the difference that a derived measure is. */
function amounts(id: string): Map<string, number> {
  const measure = all.get(id);
  assert.ok(measure, id);
  return measure.formula ? workOut(measure) : read(id);
}

function averageOfYear(measure: ShownMeasure, periods: readonly string[]): number {
  const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
  const total = (id: string, isRate: boolean) =>
    sum(
      periods.map((period) => (amounts(id).get(period) ?? NaN) * (isRate ? countDays(period) : 1)),
    );
  const days = sum(periods.map(countDays));
  const { id, quantity, formula, published } = measure;
  if (formula?.kind === 'share') {
    const isRate =
      all.get(formula.whole)?.quantity === 'rate' && !all.get(formula.whole)?.published;
    return (100 * total(formula.part, isRate)) / total(formula.whole, isRate);
  }
  if (published) return total(id, false) / open(id).display.divisor / days;
  if (quantity === 'rate') return (total(id, true) / days) * factorOf(measure);
  return total(id, false) / periods.length;
}

const near = (actual: number | null | undefined, expected: number, what: string) =>
  assert.ok(
    typeof actual === 'number' &&
      Math.abs(actual - expected) <= 1e-8 * Math.max(1, Math.abs(expected)),
    `${what}: ${actual} is not ${expected}`,
  );

/** The month this many months earlier, with the calendar of the language. */
const earlier = (period: string, months: number): string => {
  const [year = 0, month = 0] = period.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1 - months)).toISOString().slice(0, 7);
};

test('every measure has the newest figure, the changes and the extremes that its files give', () => {
  assert.ok(all.size > 0);
  for (const measure of all.values()) {
    const { id } = measure;
    const values = workOut(measure);
    const { newest, monthBefore, yearBefore, lowest, highest } = summarise(measure, '2030-01-01');
    const last = [...values.keys()].sort().at(-1) ?? '';
    const now = values.get(last) ?? NaN;
    assert.equal(newest?.period, last, id);
    near(newest?.value, now, id);
    for (const [comparison, months] of [
      [monthBefore, 1],
      [yearBefore, 12],
    ] as const) {
      const from = earlier(last, months);
      const before = values.get(from);
      assert.equal(comparison?.from, from, id);
      if (before === undefined) {
        assert.equal(comparison?.by, null, id);
        continue;
      }
      near(comparison?.by, now - before, `${id} from ${from}`);
      if (before) near(comparison?.percent, ((now - before) / before) * 100, `${id} from ${from}`);
      else assert.equal(comparison?.percent, undefined, id);
    }
    const sorted = [...values].sort(([, a], [, b]) => a - b);
    for (const [extreme, entry] of [
      [lowest, sorted[0]],
      [highest, sorted.at(-1)],
    ] as const) {
      near(extreme?.value, entry?.[1] ?? NaN, id);
      assert.ok(extreme?.periods.includes(entry?.[0] ?? ''), id);
      for (const period of extreme?.periods ?? [])
        near(values.get(period), extreme?.value ?? NaN, id);
    }
  }
});

test('every yearly average is the one that its files give', () => {
  for (const measure of all.values()) {
    const { id } = measure;
    const byYear = new Map<string, string[]>();
    for (const period of workOut(measure).keys())
      byYear.set(period.slice(0, 4), [...(byYear.get(period.slice(0, 4)) ?? []), period]);
    const { years } = summarise(measure, '2030-01-01');
    assert.deepEqual(
      years.map(({ year }) => String(year)),
      [...byYear.keys()].sort().reverse(),
      id,
    );
    for (const { year, value, months, isWhole, total } of years) {
      const periods = (byYear.get(String(year)) ?? []).sort();
      assert.deepEqual(
        months.map(({ period }) => period),
        periods,
        id,
      );
      assert.equal(isWhole, periods.length === 12, id);
      near(value, averageOfYear(measure, periods), `${id} in ${year}`);
      if (measure.published)
        near(
          total?.value,
          periods.reduce((sum, period) => sum + (read(id).get(period) ?? NaN), 0),
          id,
        );
    }
  }
});

test('every month of a measure is counted once: it has a figure, or a reason for having none', () => {
  for (const measure of all.values()) {
    const { months, absences } = summarise(measure, '2030-01-01');
    const periods = [
      ...months.filter(({ value }) => value !== null).map(({ period }) => period),
      ...absences.flatMap((absence) => absence.periods),
    ].sort();
    assert.deepEqual(
      periods,
      measure.months.map(({ period }) => period),
      measure.id,
    );
  }
});

test('every measure can be described, without a number that is none', () => {
  for (const measure of all.values()) {
    const text = describeCourse(summarise(measure, '2030-01-01'));
    assert.match(text, /^[A-Z].*\.$/, measure.id);
    assert.doesNotMatch(text, /NaN|undefined|null|Infinity/, measure.id);
  }
});

test('the parts of a total and its rest come to the total', () => {
  const [gas, ...parts] = ['gas', 'domestic', 'gas-exports', 'gas-flared'].map((id) => all.get(id));
  assert.ok(gas);
  const known = parts.flatMap((part) => part ?? []);
  for (const { period, value } of gas.months) {
    const breakdown = breakDown(gas, known, period);
    assert.equal(breakdown === undefined, value === null, period);
    if (!breakdown) continue;
    const amounts = [...breakdown.parts.map((part) => part.value ?? 0), breakdown.rest.value];
    near(
      value,
      amounts.reduce((sum, amount) => sum + amount, 0),
      period,
    );
    for (const { measure, percent } of breakdown.parts) {
      const [part, whole] = [read(measure.id).get(period), read('gas').get(period)];
      if (part !== undefined && whole)
        near(percent, (100 * part) / whole, `${measure.id} ${period}`);
    }
  }
});
