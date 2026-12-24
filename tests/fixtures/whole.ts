// Questions to the whole assistant with the data of the site, and what the reply has to say. The
// figures come from data/ by arithmetic of its own, so that a revised month changes no test.
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import type { AskResponse, Context } from '../../src/assistant/contract.ts';
import { contextFor, trace } from '../../src/assistant/pipeline.ts';
import { readFacts } from '../golden/lib/facts.ts';
import { realContext, today } from './assistant.ts';

const facts = readFacts(fileURLToPath(new URL('../../data', import.meta.url)));
const names =
  'January February March April May June July August September October November December'.split(
    ' ',
  );

/** The figures of a measure, by month: "2025-01", "2025", "2025-01..2025-06", "latest" or "ever". */
function figuresOf(id: string, time: string): [month: string, value: number][] {
  const [from = '', to = from] = time.split('..');
  const all = [...(facts.measures[id]?.values ?? [])];
  if (time === 'latest') return all.slice(-1);
  const own = all.filter(
    ([month]) => time === 'ever' || (month >= from && month.slice(0, to.length) <= to),
  );
  assert.ok(own.length, `data/ has nothing for ${id} in ${time}`);
  return own;
}

const daysIn = (month: string) =>
  new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).getUTCDate();

/** One figure for the time: the total of monthly amounts, and otherwise the average of its days. */
function valueOf(id: string, time: string): number {
  const own = figuresOf(id, time);
  const quantity = facts.measures[id]?.quantity;
  const weight = (month: string) => (quantity === 'rate' ? daysIn(month) : 1);
  const sum = own.reduce((total, [month, value]) => total + value * weight(month), 0);
  return quantity === 'volume' ? sum : sum / own.reduce((all, [month]) => all + weight(month), 0);
}

/** The months of a time from the highest figure, or from the lowest. */
const inOrder = (which: string, id: string, time: string) =>
  figuresOf(id, time).toSorted(([, a], [, b]) => (which === 'max' ? b - a : a - b));

/**
 * "crude 2024-11", "max crude 2025", "crude 2025 - crude 2024", "crude 2025 * 365 / 1000", and crude
 * in the month with the lowest price, "crude@min price-crude 2025".
 */
function evaluate(text: string): number {
  const [first = '', ...rest] = text.split(/ ([-*/]) /);
  const one = (part: string): number => {
    const [a = '', b = '', c] = part.split(' ');
    if (!b) return Number(a);
    if (c === undefined) return valueOf(a, b);
    const [id = '', which] = a.split('@');
    if (which) return valueOf(id, inOrder(which, b, c)[0]?.[0] ?? '');
    const own = figuresOf(b, c).map(([, value]) => value);
    return a === 'max' ? Math.max(...own) : Math.min(...own);
  };
  let value = one(first);
  for (let at = 0; at < rest.length; at += 2) {
    const other = one(rest[at + 1] as string);
    value = rest[at] === '-' ? value - other : rest[at] === '*' ? value * other : value / other;
  }
  return value;
}

/** The month with the highest or lowest figure: "max crude 2025". */
function monthOf(text: string): string {
  const [which = '', id = '', time = ''] = text.split(' ');
  const [year, month] = (inOrder(which, id, time)[0]?.[0] ?? '').split('-');
  return `${names[Number(month) - 1]} ${year}`;
}

/** Everything that a reply says, without its links and the names of its sources. */
export const saidBy = ({ title, interpretation, blocks, options, coverage }: AskResponse): string =>
  [title, interpretation, JSON.stringify(blocks), JSON.stringify(options), coverage?.text].join(
    ' ',
  );

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Checks lines such as "highest crude in 2025 => answer: {max crude 2025} | [max crude 2025]": the
 * kind of reply, and what its first line has to say. `{}` is a figure, `[]` a month. "~" in front of
 * a part looks in the whole reply, and "!" says what must not be in it.
 */
export function checkReplies(table: string, now = today): void {
  const context: Context = now === today ? realContext : contextFor(realContext.data, now);
  const wrong = table
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .flatMap((line) => {
      const [question = '', expected = ''] = line.split(' => ');
      const [, kinds = '', parts = ''] = /^([\w|]+)(?:: (.*))?$/.exec(expected) ?? [];
      const reply = trace(question, context).response;
      const faults = kinds.split('|').includes(reply.kind) ? [] : [`is ${reply.kind}`];
      for (const part of parts.split(' | ').filter(Boolean)) {
        const sign = /^[~!]/.exec(part)?.[0];
        const where = sign ? saidBy(reply) : reply.title;
        const text = part.slice(sign ? 1 : 0);
        const figures: number[] = [];
        const pattern = text.split(/(\{.*?\}|\[.*?\])/).map((piece) => {
          if (/^\[/.test(piece)) return monthOf(piece.slice(1, -1));
          if (!/^\{/.test(piece)) return escaped(piece);
          figures.push(evaluate(piece.slice(1, -1)));
          return '(-?[\\d,]*\\d(?:\\.\\d+)?)';
        });
        const isRight = [...where.matchAll(RegExp(pattern.join(''), 'gi'))].some(([, ...found]) =>
          figures.every((value, at) => {
            const shown = (found[at] ?? '').replaceAll(',', '');
            const digits = shown.split('.')[1]?.length ?? 0;
            return Math.abs(Number(shown) - value) <= 0.5001 * 10 ** -digits;
          }),
        );
        if (isRight === (sign === '!')) faults.push(`${sign === '!' ? 'says' : 'lacks'} "${text}"`);
      }
      return faults.length ? [`${question}\n    ${faults.join(', ')}: ${reply.title}`] : [];
    });
  assert.deepEqual(wrong, []);
}

/**
 * Checks lines such as "gas that left the country = gas exports": both get an answer, with the same
 * first line.
 */
export function checkSame(table: string, now = today): void {
  const context: Context = now === today ? realContext : contextFor(realContext.data, now);
  const replyTo = (question: string) => trace(question, context).response;
  const pairs = table.split('\n').flatMap((line) => {
    const [own, plain] = line.trim().split(' = ');
    return own && plain ? [[own, plain] as const] : [];
  });
  assert.ok(pairs.length);
  const wrong = pairs.flatMap(([own, plain]) => {
    const [a, b] = [replyTo(own), replyTo(plain)];
    const isSame = a.kind === 'answer' && a.title === b.title;
    return isSame ? [] : [`${own}\n    ${a.title}\n    ${b.title}`];
  });
  assert.deepEqual(wrong, []);
}
