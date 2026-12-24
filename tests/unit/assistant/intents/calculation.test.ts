import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import type {
  AskResponse,
  OperationValue,
  PeriodValue,
} from '../../../../src/assistant/contract.ts';
import calculation from '../../../../src/assistant/intents/calculation/index.ts';
import { trace } from '../../../../src/assistant/pipeline.ts';
import { questionAbout, type Asked } from '../../../../src/assistant/respond/questions.ts';
import { readFacts, resolvePeriods, type Facts } from '../../../golden/lib/facts.ts';
import type { PeriodRule } from '../../../golden/lib/types.ts';
import { largeContext, realContext } from '../../../fixtures/assistant.ts';
import { questions } from './calculation.questions.ts';

const facts = readFacts(fileURLToPath(new URL('../../../../data', import.meta.url)));
/** Asks this intent alone. */
const ask = (question: string, context = realContext) =>
  trace(question, context, { intents: { calculation } });

// ---------- What a right answer is, worked out here from data/

const daysIn = (month: string) =>
  new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).getUTCDate();
const add = (values: number[]) => values.reduce((sum, value) => sum + value, 0);

type Row = [month: string, value: number];
interface Group {
  name: string;
  rows: Row[];
  isWhole: boolean;
}

/** "2026-01..2026-08" and the other ways to write months in the list. */
function periodRule(text: string): PeriodRule {
  const [from = '', to] = text.split('..');
  if (to) return { from, to: to as 'latest' };
  if (text === 'all') return { from: '2000-01', to: 'latest' };
  if (/^last \d+$/.test(text)) return { lastN: Number(text.slice(5)) };
  if (/^\d{4}$/.test(text)) return { year: Number(text) };
  return text.includes('Q') ? { quarter: text } : text;
}

/** The published months of each time that is named, without those that are left out. */
function groupsIn(text: string, id: string): Group[] {
  const { values } = measureOf(id);
  const [asked = '', without] = text.split(' - ');
  const left = without ? resolvePeriods(periodRule(without), id, facts) : [];
  return asked.split(' + ').map((name) => ({
    name,
    isWhole: true,
    rows: resolvePeriods(periodRule(name), id, facts)
      .filter((month) => values.has(month) && !left.includes(month))
      .map((month): Row => [month, values.get(month) as number]),
  }));
}

function measureOf(id: string): Facts['measures'][string] {
  const measure = facts.measures[id];
  assert.ok(measure, `data/ holds ${id}`);
  return measure;
}

function groupBy(by: string, rows: Row[]): Group[] {
  const nameOf = (month: string) =>
    by === 'year'
      ? month.slice(0, 4)
      : `Q${Math.ceil(Number(month.slice(5)) / 3)} ${month.slice(0, 4)}`;
  return [...new Set(rows.map(([month]) => nameOf(month)))].map((name) => {
    const own = rows.filter(([month]) => nameOf(month) === name);
    return { name, rows: own, isWhole: own.length === (by === 'year' ? 12 : 3) };
  });
}

/** Longer months count more for a daily rate. */
function mean(id: string, rows: Row[]): number {
  const weigh = (month: string) => (measureOf(id).quantity === 'rate' ? daysIn(month) : 1);
  return (
    add(rows.map(([month, value]) => value * weigh(month))) /
    add(rows.map(([month]) => weigh(month)))
  );
}

/** A daily rate becomes the volume of its months. */
const sum = (id: string, rows: Row[]): number =>
  add(
    rows.map(([month, value]) => value * (measureOf(id).quantity === 'rate' ? daysIn(month) : 1)),
  );

/** A share of several months is that of their totals: all gas flared as a part of all gas. */
function share(id: string, rows: Row[]): number {
  const [part, whole] = { 'gas-flared-share': ['gas-flared', 'gas'] }[id] ?? [];
  assert.ok(part && whole, `the parts of ${id}`);
  const of = (own: string) =>
    sum(
      own,
      rows.map(([month]) => [month, measureOf(own).values.get(month) as number]),
    );
  return (of(part) / of(whole)) * 100;
}

const inOrder = (rows: Row[], order: string) =>
  rows.toSorted(
    (a, b) => (order === 'lowest' ? a[1] - b[1] : b[1] - a[1]) || a[0].localeCompare(b[0]),
  );

interface Expected {
  operation: string;
  /** The figures of the title, in this order. */
  figures: number[];
  /** What the title says besides. */
  says?: string[];
  /** The figures of a table, by row. */
  table?: (string | number)[][];
}

const places = ['', '', 'second ', 'third ', 'fourth ', 'fifth ', 'sixth '];
const monthName = (month: string) =>
  new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(`${month}-01`),
  );

function expectedFor(what: string, id: string, groups: Group[], isAverage: boolean): Expected {
  const rows = groups.flatMap((group) => group.rows).toSorted(([a], [b]) => a.localeCompare(b));
  const { quantity } = measureOf(id);
  const [name = '', ...rest] = what.split(' ');
  const values = rows.map(([, value]) => value);
  const months = rows.map(([month]) => monthName(month));
  const overall = (group: Row[], how = quantity === 'volume' ? 'sum' : 'mean') =>
    how === 'sum' ? sum(id, group) : mean(id, group);
  const by = /\b(quarter|year)\b/.exec(what)?.[1];
  const how = /\b(mean|sum)$/.exec(what)?.[1];

  if (name === 'list') return { operation: 'range', figures: values, says: months, table: rows };
  if (name === 'span')
    return {
      operation: rows.length === 1 ? 'point' : quantity === 'share' ? 'share' : 'range',
      figures: [
        quantity === 'share' ? share(id, rows) : overall(rows, rest.length ? 'mean' : undefined),
      ],
      table: rows,
    };
  if (rest[0] === 'each')
    return {
      operation: isAverage ? 'mean' : name === 'sum' ? 'sum' : 'range',
      figures: groups.map((group) => overall(group.rows, name)),
      table: groups.map((group) => [overall(group.rows, name)]),
    };
  if (/^(best|worst|place)$/.test(name) && how && (by || rest[0] === 'of')) {
    const all = by ? groupBy(by, rows) : groups;
    const order = name === 'worst' ? 'lowest' : 'highest';
    const whole = all
      .filter(({ isWhole }) => isWhole)
      .map((group): Row => [group.name, overall(group.rows, how)]);
    const [found] = inOrder(whole, order).slice(name === 'place' ? Number(rest[0]) - 1 : 0);
    assert.ok(found);
    return {
      operation: name === 'place' ? 'rank' : name === 'best' ? 'max' : 'min',
      figures: [found[1]],
      says: [found[0].replace(/^(\d{4})-(Q\d)$/, '$2 $1')],
      table: all.map((group) => [overall(group.rows, how)]),
    };
  }
  if (rest[0] === 'by' && by) {
    const all = groupBy(by, rows).map((group): Row => {
      if (name !== 'max' && name !== 'min') return [group.name, overall(group.rows, name)];
      const [best] = inOrder(group.rows, name === 'max' ? 'highest' : 'lowest');
      return best as Row;
    });
    const ends = all.length > 4 ? undefined : all.map(([, value]) => value);
    return { operation: name, figures: ends ?? [], table: all.map(([, value]) => [value]) };
  }
  if (/^(max|min|both)$/.test(name)) {
    const ends = (
      name === 'both' ? ['highest', 'lowest'] : [name === 'max' ? 'highest' : 'lowest']
    ).map((order) => inOrder(rows, order)[0] as Row);
    const ties = rows.filter(([, value]) => ends.some((end) => end[1] === value));
    return {
      operation: name === 'both' ? 'range' : name,
      figures: ends.map(([, value]) => value),
      says: ties.flatMap(([month]) => monthName(month).split(' ')),
    };
  }
  if (name === 'place' && rest[0] === 'of') {
    const [, month, order = ''] = rest;
    const own = rows.find((row) => row[0] === month) as Row;
    const place =
      1 + rows.filter(([, value]) => (order === 'lowest' ? value < own[1] : value > own[1])).length;
    return {
      operation: order === 'lowest' ? 'min' : 'max',
      figures: [rows.length].filter((count) => count > 9),
      says: [`${monthName(own[0])} was the ${places[place]}${order} of`],
    };
  }
  if (name === 'place') {
    const [place, order = ''] = rest;
    const found = inOrder(rows, order)[Number(place) - 1] as Row;
    const ties = rows.filter(([, value]) => value === found[1]);
    return {
      operation: 'rank',
      figures: [found[1]],
      says: ties.flatMap(([month]) => monthName(month).split(' ')),
    };
  }
  if (name === 'top') {
    const [count, order = ''] = rest;
    const ranked = inOrder(rows, order).slice(0, count === 'all' ? undefined : Number(count));
    const shown = ranked.length > 3 ? [ranked[0] as Row, ranked.at(-1) as Row] : ranked;
    return {
      operation: 'rank',
      figures: shown.map(([, value]) => value),
      says: shown.map(([month]) => monthName(month)),
      table: ranked,
    };
  }
  if (name === 'mean') return { operation: 'mean', figures: [mean(id, rows)] };
  if (what === 'per day')
    return {
      operation: 'mean',
      figures: [sum(id, rows) / add(rows.map(([month]) => daysIn(month)))],
    };
  if (name === 'sum') return { operation: 'sum', figures: [sum(id, rows)] };
  if (name === 'gap')
    return { operation: 'difference', figures: [Math.max(...values) - Math.min(...values)] };

  // The months above or below a figure.
  const isDaily = what.endsWith(' a day');
  const limit = rest[0] === 'average' ? mean(id, rows) : Number(rest[0]);
  const found = rows.filter(([month, value]) => {
    const own = isDaily ? value / daysIn(month) : value;
    return { above: own > limit, below: own < limit, from: own >= limit, to: own <= limit }[name];
  });
  const says = { above: 'above', below: 'below', from: 'at least', to: 'at most' }[name] ?? '?';
  return {
    operation: 'compare',
    figures: [],
    says: [
      says,
      rows.length === 1
        ? `which is ${found.length ? '' : 'not '}${says}`
        : found.length === rows.length
          ? `all ${rows.length} months`
          : `${found.length || 'none'} of the ${rows.length} months`,
    ],
    ...(found.length && rows.length > 1 ? { table: found.map(([month]) => [month]) } : {}),
  };
}

// ---------- What the reply says

const months =
  'January|February|March|April|May|June|July|August|September|October|November|December';
/** The figures of a title as they are written, without months, quarters and years. */
const figuresIn = (title: string): string[] =>
  title
    .slice(title.lastIndexOf(': ') + 2)
    .replace(new RegExp(`(${months})( 20\\d\\d)?|Q\\d( 20\\d\\d)?|\\b20\\d\\d\\b(?!\\.)`, 'g'), '')
    .match(/\d[\d,]*(\.\d+)?/g) ?? [];

/** The same figure as it is rounded, in thousands or millions as well. */
function isSame(shown: string | number, expected: number): boolean {
  const text = String(shown).replaceAll(',', '');
  const step = 0.51 * 10 ** -(text.split('.')[1] ?? '').length;
  return [1, 1e3, 1e6, 1e-3, 1e-6].some(
    (scale) =>
      Math.abs(Number(text) * scale - expected) <=
      (scale === 1 ? step : Math.min(step * scale, Math.abs(expected) / 100)),
  );
}

const contains = (shown: readonly (readonly unknown[])[], expected: (string | number)[][]) =>
  shown.length === expected.length &&
  expected.every((cells, row) =>
    cells.every((cell) =>
      shown[row]?.some((own) =>
        typeof cell === 'number' ? typeof own === 'number' && isSame(own, cell) : own === cell,
      ),
    ),
  );

function problemsOf(line: string): string[] {
  const [question = '', what = '', id = '', when = ''] = line
    .split(/ => |; /)
    .map((part) => part.trim());
  const { response, dropped } = ask(question);
  const { kind, title, query, blocks, options = [] } = response;
  const problems: string[] = [];
  const check = (isRight: boolean, problem: string) => isRight || problems.push(problem);
  if (what === 'no') {
    check(kind !== 'answer', `an answer: ${title}`);
    return problems;
  }
  if (what === 'ask') {
    check(kind === 'clarify' && options.length > 1, `${kind}: ${title}`);
    for (const option of options)
      check(ask(option.question).response.kind === 'answer', `offers "${option.question}"`);
    check(!dropped.length, `drops ${dropped.map((option) => option.question).join()}`);
    return problems;
  }
  const groups = groupsIn(when, id);
  check(query.measures.join() === id, `about ${query.measures.join()}`);
  if (what === 'none' || what === 'no total') {
    check(kind === 'not_covered', kind);
    check(what === 'none' ? title.includes('no figures for') : title.endsWith(': no total'), title);
    return problems;
  }
  check(kind === 'answer', `${kind}: ${title}`);
  const {
    operation,
    figures,
    says = [],
    table,
  } = expectedFor(what, id, groups, question.includes('average'));
  const periods = groups.flatMap(({ rows }) => rows.map(([month]) => month)).sort();
  check(query.operation === operation, `${query.operation}, and not ${operation}`);
  check([...query.periods].sort().join() === periods.join(), `months ${query.periods.join()}`);
  const shown = figuresIn(title);
  if (figures.length)
    check(
      shown.length === figures.length &&
        figures.every((value, at) => isSame(shown[at] ?? '', value)),
      `${title}, and not ${figures.join()}`,
    );
  for (const words of says) check(title.includes(words), `${title}, without "${words}"`);
  if (table)
    check(
      blocks.some(
        (block) =>
          block.type === 'table' &&
          contains(
            // Months without a figure have an empty row.
            block.rows.filter((row) => !row.includes(null)),
            table,
          ),
      ) ||
        (periods.length > 36 && blocks.some(({ label }) => label === 'Every month')),
      `no table with ${JSON.stringify(table).slice(0, 200)}`,
    );
  return problems;
}

for (const [kind, list] of Object.entries(questions))
  test(`${kind}: every question of the list gets the answer that data/ gives`, () => {
    const lines = list.split('\n').filter((line) => line.trim());
    assert.ok(lines.length >= 30, `${lines.length} questions`);
    const wrong = lines.flatMap((line) =>
      problemsOf(line).map((problem) => `${line.trim()}\n    ${problem}`),
    );
    assert.deepEqual(wrong, []);
  });

// ---------- What else a reply has to say. Mostly with the made-up data, which has oil from January
// 2024 to October 2026 and gas from January 2021.

const reply = (question: string, context = largeContext) => ask(question, context).response;
const labels = ({ blocks }: AskResponse) => blocks.map(({ label }) => label);
const textUnder = ({ blocks }: AskResponse, label: string): string => {
  const block = blocks.find((item) => item.label === label);
  return block && 'text' in block ? block.text : '';
};
const calculations: OperationValue[] = [
  { name: 'max' },
  { name: 'min' },
  { name: 'rank', place: 2, order: 'highest' },
  { name: 'rank', count: 3, order: 'lowest' },
  { name: 'mean' },
  { name: 'range' },
  { name: 'threshold', side: 'above', limit: 'average' },
];

test('every measure can be asked about, with the questions that the assistant offers', () => {
  for (const context of [largeContext, realContext])
    for (const { measure, latest = '' } of context.measures.values()) {
      const label = latest.slice(0, 4);
      const year: PeriodValue = { form: 'span', from: `${label}-01`, to: `${label}-12`, label };
      const isAmount = /^(rate|volume)$/.test(measure.quantity);
      const all: Asked[] = [
        { periods: [year], tasks: [] },
        ...calculations.map((task) => ({ periods: [year], tasks: [task] })),
        ...(isAmount ? [{ periods: [year], tasks: [{ name: 'sum' } as const] }] : []),
        { periods: [], tasks: [], by: 'year' },
        { periods: [], tasks: [{ name: 'max' }], by: 'quarter' },
      ];
      for (const asked of all) {
        const question = questionAbout(measure, asked) ?? '';
        const { kind, query } = reply(question, context);
        assert.deepEqual([kind, ...query.measures], ['answer', measure.id], question);
      }
    }
});

test('a time that is left out is named, and its month is not in the reply', () => {
  const { interpretation, query, title } = reply('average crude oil in 2025 without June');
  assert.equal(
    interpretation,
    'Average crude oil only, 2025 (January to December 2025) without June 2025.',
  );
  assert.equal(query.periods.length, 11);
  assert.match(title, /January to May and July to December 2025/);
  // Nothing remains, or nothing is known to remain.
  assert.notEqual(reply('crude oil in 2025 except 2025').kind, 'answer');
  assert.notEqual(reply('crude oil except June').kind, 'answer');
});

test('two times that do not fit together are not answered', () => {
  for (const question of [
    'crude oil in 2025 in June 2026',
    'highest crude oil in 2025, June 2026',
    'crude oil in Q1 2026 and in 2026',
    'Was June 2025 the best month for crude oil in 2026?',
  ])
    assert.notEqual(reply(question).kind, 'answer', question);
  assert.equal(reply('crude oil in Q1 2025 and in June 2026').kind, 'answer');
});

test('a quarter or a year that is not complete does not win, and the reply says so', () => {
  const response = reply('best quarter for crude oil in 2026');
  assert.match(response.title, /in Q[123] 2026$/);
  assert.match(
    textUnder(response, 'Without Q4 2026'),
    /^Only 1 of its 3 months are published\. Its average so far is [\d,.]+ kb\/d/,
  );
  assert.match(reply('which year had the most gas flaring').title, /in 202[1-5]$/);
  // Its months stand for its name.
  assert.match(reply('annual crude oil production').title, /in January to October 2026$/);
});

test('oil by year has the average day and the whole volume', () => {
  const [table] = reply('annual crude oil production').blocks;
  assert.deepEqual(
    table?.type === 'table' && table.columns.map(({ label, unit }) => [label, unit]),
    [
      ['Year', undefined],
      ['Average', 'kb/d'],
      ['Total', 'million barrels'],
    ],
  );
});

test('a long time is shown by year, and the reply says how to see the months', () => {
  const response = reply('gas production since 2021');
  assert.ok(labels(response).includes('By year'));
  assert.ok(!labels(response).includes('By month'));
  assert.match(textUnder(response, 'Every month'), /Ask for one year/);
  for (const label of ['The highest month', 'The lowest month', 'The last month'])
    assert.ok(labels(response).includes(label), label);
  const ranking = reply('rank all months by gas production');
  const table = ranking.blocks.find((block) => block.type === 'table');
  assert.equal(table?.rows.length, 36);
  assert.match(textUnder(ranking, 'Not in the table'), /first 36 of 70 months/);
});

test('"month by month" adds the months to a calculation', () => {
  const response = reply('crude oil month by month in Q2 2026 and the quarterly average');
  assert.equal(response.query.operation, 'mean');
  assert.ok(labels(response).includes('By month'));
  assert.ok(!labels(reply('average crude oil in Q2 2026')).includes('By month'));
});

test('what does not add up gets no total, but its average', () => {
  const response = reply('total crude price in 2025', realContext);
  assert.equal(response.kind, 'not_covered');
  assert.match(textUnder(response, 'Why'), /cannot be added up/);
  assert.match(textUnder(response, 'Average'), /^Over 12 months this is US\$[\d.]+ a barrel\.$/);
});

test('"the highest daily production" says that there are no single days', () => {
  assert.match(
    textUnder(reply('highest daily crude oil production in 2025'), 'Days'),
    /no single days/,
  );
  assert.equal(textUnder(reply('highest crude oil production in 2025'), 'Days'), '');
});

test('equal months are all named, and share a place', () => {
  const { title, blocks } = reply('second highest month for active rigs', realContext);
  const ranked = inOrder([...measureOf('rigs-active').values], 'highest');
  const [, second] = ranked;
  for (const [month] of ranked.filter(([, value]) => value === second?.[1]))
    assert.ok(title.includes(monthName(month).split(' ')[0] as string), title);
  const table = blocks.find((block) => block.type === 'table');
  const places = ranked
    .slice(0, 2)
    .map(([, value]) => ranked.findIndex((row) => row[1] === value) + 1);
  assert.deepEqual(
    table?.rows.map(([place]) => place),
    places,
  );
});

test('a figure in the question is compared in the unit of the measure', () => {
  const one = reply('was crude oil above 1 million barrels a day in June 2026');
  assert.match(one.title, /kb\/d, which is above 1,000 kb\/d$/);
  assert.equal(textUnder(one, 'Compared with'), '1 million barrels a day is 1,000 kb/d.');
  const never = reply('how many months was crude oil above 9 million barrels a day');
  assert.match(never.title, /none of the 34 months was above 9,000 kb\/d$/);
  assert.match(textUnder(never, 'Months'), /^The highest was /);
  // The figures cannot be compared with money, or with a number that has no sense for them.
  for (const limit of ['5 billion naira', '3 tonnes', '5'])
    assert.notEqual(reply(`how many months was crude oil above ${limit}`).kind, 'answer', limit);
});

test('a total and an average in another unit', () => {
  const total = reply('crude oil production in 2025 in litres');
  assert.match(total.title, /^Total crude oil only, 2025: [\d.]+ billion litres$/);
  const daily = reply('average crude oil production in 2025 in barrels per day');
  assert.match(daily.title, /: 1,\d{3},\d{3} barrels a day$/);
  assert.notEqual(reply('crude oil production in 2025 in tonnes').kind, 'answer');
  // Barrels a month are the volume of each month, and not a daily rate.
  const monthly = reply('average barrels of crude oil per month in 2025', realContext);
  const year = resolvePeriods({ year: 2025 }, 'crude', facts).map((month): Row => [
    month,
    measureOf('crude').values.get(month) as number,
  ]);
  assert.match(monthly.title, / million barrels a month$/);
  assert.ok(isSame(figuresIn(monthly.title)[0] ?? '', sum('crude', year) / 12), monthly.title);
});

test('several totals are in the unit that was asked for, with one scale', () => {
  const both = reply('crude oil production in 2025 and January 2026 in litres', realContext);
  assert.match(
    both.title,
    /: [\d.]+ billion litres in 2025 and [\d.]+ billion litres in January 2026$/,
  );
  const year = resolvePeriods({ year: 2025 }, 'crude', facts).map((month): Row => [
    month,
    measureOf('crude').values.get(month) as number,
  ]);
  // One barrel is 158.987 litres, and the volumes are in million barrels.
  const [first = ''] = figuresIn(both.title);
  assert.ok(isSame(first, sum('crude', year) * 0.158987295), both.title);
});

test('"a day" and "in barrels a day" ask for the average day, also of a year', () => {
  for (const question of [
    'annual crude oil production in 2025 in barrels per day',
    'how much crude oil was produced per day in 2025',
  ])
    assert.match(reply(question).title, /(barrels a day|kb\/d) on average$/, question);
  assert.match(reply('how much crude oil was produced in 2025').title, /million barrels$/);
});

test('a limit is about all months, or it is not answered', () => {
  const both = reply('Did crude oil stay above 1,000 kb/d in 2025? What was the lowest month?');
  assert.match(both.title, /all 12 months were above 1,000 kb\/d and lowest /);
  for (const question of [
    'average crude oil production of the months above 1.4 million barrels a day in 2025',
    'lowest month above 1.4 million barrels a day for crude oil in 2025',
    'crude oil at least 1.4 and at most 1.5 million barrels a day in 2025',
    'at least 3 months of crude oil production in 2025',
  ])
    assert.notEqual(reply(question).kind, 'answer', question);
});

test('nothing is the best of one, and a month without a figure is not judged', () => {
  const question = 'which of 2019 and 2025 had the highest crude oil production';
  assert.notEqual(reply(question).kind, 'answer');
  // The other months of the year are asked about too, but December has no figure.
  const december = reply('was December 2026 the best month for crude oil in 2026', realContext);
  assert.match(december.title, /no figures for December 2026$/);
  const quarters = reply('crude oil production by quarter in June 2023 and July 2026', realContext);
  assert.match(quarters.title, /no figure for June 2023$/);
});

test('one month, two measures or a change belong to other intents', () => {
  for (const question of [
    'crude oil in June 2026',
    'latest crude oil production',
    'highest crude oil production in June 2026',
    'crude oil and gas production in 2025',
    'change in crude oil production in 2025',
    'crude oil production in 2025 compared with 2024',
    'what share of gas was exported in 2025',
    'why did crude oil fall in 2025',
  ]) {
    const { response } = ask(question, largeContext);
    assert.notEqual(response.kind, 'answer', question);
  }
});
