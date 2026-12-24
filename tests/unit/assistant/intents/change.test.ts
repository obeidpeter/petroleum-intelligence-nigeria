// Asks the list in tests/fixtures/changes.ts. The figures come from arithmetic of its own.
import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import type { AskResponse } from '../../../../src/assistant/contract.ts';
import changeIntent from '../../../../src/assistant/intents/change/index.ts';
import { trace } from '../../../../src/assistant/pipeline.ts';
import { changeQuestionFor, nameInText } from '../../../../src/assistant/respond/words.ts';
import { largeContext, realContext } from '../../../fixtures/assistant.ts';
import {
  changeContext,
  changeQuestions,
  wasPublished,
  type ChangeQuestion,
} from '../../../fixtures/changes.ts';
import { evaluate, readFacts } from '../../../golden/lib/facts.ts';

const facts = readFacts(fileURLToPath(new URL('../../../../data', import.meta.url)), wasPublished);

/**
 * Asks this intent alone. What the whole assistant says about a question depends on every other
 * module, and is checked by the golden questions.
 */
const ask = (question: string, context = changeContext) =>
  trace(question, context, { intents: { change: changeIntent } }).response;

const monthNames =
  'January February March April May June July August September October November December'.split(
    ' ',
  );
const nameOf = (month: string) =>
  `${monthNames[Number(month.slice(5)) - 1] ?? ''} ${month.slice(0, 4)}`;
const addMonths = (month: string, count: number) => {
  const number = Number(month.slice(0, 4)) * 12 + Number(month.slice(5)) - 1 + count;
  return `${Math.floor(number / 12)}-${String((number % 12) + 1).padStart(2, '0')}`;
};
const daysIn = (month: string) =>
  new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).getUTCDate();

/** The published months of a measure that "2026-06", "latest-1" or "2026-01..latest" mean. */
function monthsOf(id: string, text: string): string[] {
  const all = [...(facts.measures[id]?.values.keys() ?? [])];
  const one = (name: string) =>
    name.startsWith('latest') ? (all.at(-1 - Number(name.split('-')[1] ?? 0)) as string) : name;
  const [from = '', to = from] = text.split('..').map(one);
  return all.filter((month) => month >= from && month <= to);
}

interface Expected {
  operation: RegExp;
  /** The published months that the reply is about. */
  periods: string[];
  /** Set for a year that is not over: the reply is about its months in both years, and says so. */
  isPart?: boolean;
  /** Figures in the unit of the measure, which the reply shows as figures. */
  figures: number[];
  /** The change that the title says, from the first to the second. */
  change?: { from: number; to: number };
  /** What the title has to say. */
  title: string[];
}

function expectedOf(id: string, shows: string): Expected {
  const values = facts.measures[id]?.values ?? new Map<string, number>();
  const valueOf = (month: string) => {
    const value = values.get(month);
    if (value === undefined) throw new Error(`${id} has no figure for ${month}`);
    return value;
  };
  const between = (months: string[]) => {
    const [from, to] = [valueOf(months[0] as string), valueOf(months.at(-1) as string)];
    return { figures: [from, to, to - from], change: { from, to } };
  };
  const steps = (months: string[]) =>
    months
      .filter((month) => values.has(month) && values.has(addMonths(month, -1)))
      .map((month) => {
        const [from, to] = [valueOf(addMonths(month, -1)), valueOf(month)];
        return { month, from, to, size: to - from };
      });

  if (shows === 'now') {
    const [latest = ''] = monthsOf(id, 'latest');
    const others = [monthsOf(id, 'latest-1')[0] as string, addMonths(latest, -12)];
    const figures = others
      .filter((month) => values.has(month))
      .flatMap((month) => [valueOf(month), valueOf(latest) - valueOf(month)]);
    return {
      operation: /^trend$/,
      periods: monthsOf(id, `${addMonths(latest, -12)}..latest`),
      figures: [valueOf(latest), ...figures],
      title: [nameOf(latest)],
    };
  }
  const [, kind = '', rest = shows] = /^(trend|largest|steps|mean|sum) (.+)$/.exec(shows) ?? [];
  if (kind === 'trend') {
    const months = monthsOf(id, rest);
    const all = months.map(valueOf);
    const { figures, change } = between(months);
    return {
      operation: /^trend$/,
      periods: months,
      figures: [...figures, Math.max(...all), Math.min(...all)],
      change,
      title: [nameOf(months.at(-1) as string)],
    };
  }
  if (kind === 'steps') {
    const months = monthsOf(id, rest);
    // "From June to November" has no step into June.
    const list = steps(rest.includes('latest') || /-01\.\./.test(rest) ? months : months.slice(1));
    return {
      operation: /^difference$/,
      periods: months,
      figures: list.flatMap(({ to, size }) => [to, size]),
      title: [nameOf(months.at(-1) as string)],
    };
  }
  if (kind === 'largest') {
    const [direction, span = ''] = rest.split(' ');
    const months = monthsOf(id, span);
    const list = steps(/-0[2-9]\.\./.test(span) ? months.slice(1) : months);
    const sizeOf = ({ size }: { size: number }) =>
      direction === 'up' ? size : direction === 'down' ? -size : Math.abs(size);
    const [first] = list.toSorted((a, b) => sizeOf(b) - sizeOf(a));
    if (!first) throw new Error(`${id} has no change in ${span}`);
    return {
      operation: /^difference$/,
      periods: months,
      figures: [first.from, first.to, first.size],
      change: first,
      title: [nameOf(first.month)],
    };
  }
  if (kind) {
    const groups = rest.split(' / ').map((span) => monthsOf(id, span));
    const isRate = facts.measures[id]?.quantity === 'rate';
    const results = groups.map((over) =>
      kind === 'sum' && isRate
        ? over.reduce((total, month) => total + valueOf(month) * daysIn(month), 0) / 1000
        : evaluate({ fn: kind as 'mean' | 'sum', measure: id, over }, facts),
    );
    const [from = 0, to = 0] = results;
    const isPair = groups.length === 2;
    const isPart = isPair && groups.some((months) => /-11$|-10$|-08$/.test(months.at(-1) ?? ''));
    return {
      operation: /^(compare|difference)$/,
      periods: groups.flat(),
      isPart,
      figures: isPair ? [from, to, to - from] : results,
      ...(isPair ? { change: { from, to } } : {}),
      // Which months are compared belongs in the first line when a year is not over.
      title: isPart ? ['('] : [],
    };
  }
  const [month = '', against] = shows.split(' / mean ');
  if (against) {
    const over = monthsOf(id, against);
    const [own = ''] = monthsOf(id, month);
    const [from, to] = [evaluate({ fn: 'mean', measure: id, over }, facts), valueOf(own)];
    return {
      operation: /^(compare|difference)$/,
      periods: [...over, own],
      figures: [from, to, to - from],
      change: { from, to },
      title: [nameOf(own)],
    };
  }
  const months = shows
    .split(/ -> |, /)
    .flatMap((part) =>
      part === 'latest-12'
        ? addMonths(monthsOf(id, 'latest')[0] as string, -12)
        : monthsOf(id, part),
    );
  const isPair = months.length === 2;
  return {
    operation: /^(compare|difference)$/,
    periods: months,
    ...(isPair ? between(months) : { figures: months.map(valueOf) }),
    title: [nameOf(months.at(-1) as string)],
  };
}

/** What a visitor sees as a figure, and not in a sentence. */
const figuresIn = ({ blocks }: AskResponse): number[] =>
  blocks.flatMap((block) => {
    if (block.type === 'stat') return [block.value];
    if (block.type === 'calc') return block.value ?? [];
    return block.type === 'table'
      ? block.rows.flat().filter((cell) => typeof cell === 'number')
      : [];
  });
/** A difference may be shown without its sign, and nothing is shown with more than two decimals. */
const isShown = (expected: number, among: readonly number[]) =>
  among.some((value) => Math.abs(Math.abs(value) - Math.abs(expected)) < 0.0051);

const list = (items: readonly string[]) => [...new Set(items)].sort().join(', ');

/** What is wrong with the reply to one question. */
function problemsOf({ question, measure = '', shows, flags }: ChangeQuestion): string[] {
  const response = ask(question);
  const { kind, title, query } = response;
  if (shows === '-') return query.intent === 'none' ? [] : [`${kind}: ${title}`];
  const problems: string[] = [];
  const need = (isRight: boolean, problem: string) => isRight || problems.push(problem);
  if (shows === 'ask') {
    need(kind === 'clarify', `${kind}: ${title}`);
    for (const option of response.options ?? []) {
      const reply = ask(option.question);
      need(reply.kind === 'answer', `"${option.question}" gives ${reply.kind}: ${reply.title}`);
    }
    return problems;
  }
  const [isRefusal, words = ''] = [shows.startsWith('no figure'), shows.split(': ')[1]];
  if (isRefusal) {
    need(kind === 'not_covered' && query.measures.join() === measure, `${kind}: ${title}`);
    need(JSON.stringify(response).includes(words), `no "${words}" in it: ${title}`);
    return problems;
  }

  const expected = expectedOf(measure, shows);
  const values = facts.measures[measure]?.values;
  need(kind === 'answer', `${kind}: ${title}`);
  need(query.measures.join() === measure, `the measure is ${query.measures.join()}`);
  need(expected.operation.test(query.operation), `the operation is ${query.operation}`);
  const published = query.periods.filter((month) => values?.has(month));
  const among = expected.isPart
    ? published.filter((month) => expected.periods.includes(month))
    : published;
  need(list(among) === list(expected.periods), `the months are ${list(published)}`);
  for (const part of expected.title) need(title.includes(part), `no "${part}" in "${title}"`);

  const unit = flags.find((flag) => flag.startsWith('in '))?.slice(3);
  const shown = figuresIn(response);
  const factor = unit === 'barrels a day' ? 1000 : unit === 'Bscf' ? 0.001 : 1;
  for (const figure of expected.figures)
    need(isShown(figure * factor, shown), `no ${figure * factor} among the figures`);

  if (expected.change) {
    const { from, to } = expected.change;
    const direction = to === from ? 'unchanged' : to > from ? 'up' : 'down';
    const said = /\b(up|higher)\b/.test(title.replace(/, not .*/, ''))
      ? 'up'
      : /\b(down|lower)\b/.test(title.replace(/, not .*/, ''))
        ? 'down'
        : 'unchanged';
    // "May was lower" about May and June means that it went up.
    const [, own = ''] = /: (?:yes, |no, )?(\w+(?: \d+)?) was /.exec(title) ?? [];
    const [first = '', last = ''] = [expected.periods[0], expected.periods.at(-1)].map((month) =>
      nameOf(month as string),
    );
    const isEarlier = Boolean(own) && first.startsWith(own) && !last.startsWith(own);
    const turned = { up: 'down', down: 'up', unchanged: 'unchanged' }[said] ?? '';
    need((isEarlier ? turned : said) === direction, `it went ${direction}: "${title}"`);
    const claim = flags.find((flag) => /^(says|assumes) /.test(flag));
    const isRight = claim?.endsWith(direction);
    if (claim?.startsWith('says'))
      need(title.includes(isRight ? ': yes, ' : ': no, '), `the claim is ${isRight}: "${title}"`);
    if (claim?.startsWith('assumes'))
      need(title.includes(', not ') !== isRight, `the claim is ${isRight}: "${title}"`);
    const percent = ((to - from) / from) * 100;
    if (flags.includes('percent')) {
      need(isShown(percent, shown), `no ${percent}% among the figures`);
      need(/ \d[\d,.]*% \(/.test(title), `the percentage does not come first: "${title}"`);
    }
  }
  if (flags.includes('chart'))
    need(
      response.links.some(({ label }) => /by month/.test(label)) &&
        /For a chart, follow the link/.test(JSON.stringify(response.blocks)),
      'no way to a chart',
    );
  return problems;
}

test('there are about thirty questions of each kind, and none twice', () => {
  const questions = changeQuestions.map(({ question }) => question);
  assert.ok(questions.length > 200);
  assert.equal(new Set(questions).size, questions.length);
});

for (const group of new Set(changeQuestions.map((item) => item.group)))
  test(`${group}: every question gets its reply`, () => {
    const wrong = changeQuestions
      .filter((item) => item.group === group)
      .flatMap((item) => {
        const problems = problemsOf(item);
        return problems.length ? [`${item.question}\n    ${problems.join('\n    ')}`] : [];
      });
    assert.equal(wrong.join('\n'), '');
  });

test('every measure can be asked about with the questions that the assistant offers', () => {
  for (const context of [largeContext, realContext])
    for (const { measure, latest = '', months } of context.measures.values()) {
      const name = nameInText(measure);
      const before = months.at(-2) as string;
      const reply = (question: string) => {
        const { kind, query } = ask(question, context);
        return [kind, query.operation, query.measures.join(), query.periods.join()];
      };
      const answered = (operation: string, ...periods: string[]) => [
        'answer',
        operation,
        measure.id,
        periods.join(),
      ];
      if (before === addMonths(latest, -1))
        assert.deepEqual(
          reply(changeQuestionFor(measure, latest)),
          answered('difference', before, latest),
        );
      assert.deepEqual(
        reply(`Compare ${name} in ${nameOf(before)} and ${nameOf(latest)}`),
        answered('compare', before, latest),
      );
      assert.deepEqual(
        reply(`What is the trend in ${name} from ${nameOf(before)} to ${nameOf(latest)}?`),
        answered('trend', before, latest),
      );
      assert.deepEqual(reply(`Chart of ${name}`), answered('trend', ...months));
    }
});

test('the reply counts the months that there are, and not those asked for', () => {
  const months = monthsOf('combined', '2024-01..latest');
  const { interpretation, coverage } = ask('How has oil production changed in the last 10 years?');
  assert.match(
    interpretation,
    new RegExp(`These are the last ${months.length} months with a figure`),
  );
  assert.match(coverage?.text ?? '', new RegExp(`^${months.length} of the 120 months`));
});
