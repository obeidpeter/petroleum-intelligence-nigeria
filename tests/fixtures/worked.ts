// Works out a figure from data/ with arithmetic of its own, apart from the assistant. The notation is
// explained in ratios.ts: "sum(domestic@2026-01..2026-06) / gas@2026-06 * 100".
import { readFacts, type Facts } from '../golden/lib/facts.ts';

/** One figure for each month. A plain number is a list of one. */
type Values = { value: number; days: number; quantity?: string }[];

const daysIn = (month: string) =>
  new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).getUTCDate();

const only = (values: Values): number => {
  const [first, ...others] = values;
  if (!first || others.length) throw new Error(`One figure is needed here, not ${values.length}`);
  return first.value;
};
const plain = (value: number): Values => [{ value, days: 1 }];
const sumOf = (numbers: number[]) => numbers.reduce((total, number) => total + number, 0);
const values = (items: Values) => items.map(({ value }) => value);
const byDays = (items: Values) => sumOf(items.map(({ value, days }) => value * days));

const functions: Record<string, (...given: Values[]) => number> = {
  sum: (items) => sumOf(values(items as Values)),
  vol: (items) => byDays(items as Values),
  day: (given) => {
    const items = given as Values;
    const amount = items[0]?.quantity === 'rate' ? byDays(items) : sumOf(values(items));
    return amount / sumOf(items.map(({ days }) => days));
  },
  mean: (items) => sumOf(values(items as Values)) / (items as Values).length,
  max: (...given) => Math.max(...given.flatMap(values)),
  min: (...given) => Math.min(...given.flatMap(values)),
};

/** The published months of a measure that "2026-06", "2026-01..2026-08", "2026" or "latest" mean. */
export function publishedMonths(facts: Facts, id: string, months: string): string[] {
  const measure = facts.measures[id];
  if (!measure) throw new Error(`data/ holds no measure "${id}"`);
  const all = [...measure.values.keys()];
  if (months === 'latest') return all.slice(-1);
  const [from = '', to = from] = months.split('..');
  return all.filter((month) => month >= from && month.slice(0, to.length) <= to);
}

/** The latest month in which all of these measures have a figure. */
export const commonMonth = (facts: Facts, ids: readonly string[]): string =>
  publishedMonths(facts, ids[0] ?? '', '2000..latest')
    .filter((month) => ids.every((id) => facts.measures[id]?.values.has(month)))
    .at(-1) ?? '';

export function workOut(text: string, facts: Facts, latest = 'latest'): number {
  const parts =
    text.match(/[a-z][a-z-]*@[a-z0-9.-]*[a-z0-9]|[a-z]+|\d+(?:\.\d+)?|[-+*/(),]/g) ?? [];
  let at = 0;
  const take = (...wanted: string[]) =>
    wanted.includes(parts[at] ?? '') ? parts[at++] : undefined;

  const single = (): Values => {
    if (take('(')) {
      const inner = sum();
      if (!take(')')) throw new Error(`A bracket is missing in "${text}"`);
      return inner;
    }
    const part = parts[at++] ?? '';
    if (/^\d/.test(part)) return plain(Number(part));
    const [id = '', months] = part.split('@');
    if (months !== undefined) {
      const measure = facts.measures[id];
      const found = publishedMonths(facts, id, months === 'latest' ? latest : months);
      if (!measure || !found.length) throw new Error(`No figure for "${part}"`);
      return found.map((month) => ({
        value: measure.values.get(month) as number,
        days: daysIn(month),
        quantity: measure.quantity,
      }));
    }
    const work = functions[part];
    if (!work || !take('(')) throw new Error(`"${part}" was not read in "${text}"`);
    const given = [sum()];
    while (take(',')) given.push(sum());
    if (!take(')')) throw new Error(`A bracket is missing in "${text}"`);
    return plain(work(...given));
  };
  const product = (): Values => {
    let left = single();
    for (let sign = take('*', '/'); sign; sign = take('*', '/')) {
      const [a, b] = [only(left), only(single())];
      left = plain(sign === '*' ? a * b : a / b);
    }
    return left;
  };
  const sum = (): Values => {
    let left = product();
    for (let sign = take('+', '-'); sign; sign = take('+', '-')) {
      const [a, b] = [only(left), only(product())];
      left = plain(sign === '+' ? a + b : a - b);
    }
    return left;
  };

  const result = only(sum());
  if (at < parts.length)
    throw new Error(`"${parts.slice(at).join(' ')}" was not read in "${text}"`);
  return result;
}

/** The figures of data/ up to these months, so that a new file does not change what is latest. */
export const factsUntil = (folder: string, until: (series: string) => string): Facts =>
  readFacts(folder, (series, month) => month <= until(series));
