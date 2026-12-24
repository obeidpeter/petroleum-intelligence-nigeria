import assert from 'node:assert/strict';
import test from 'node:test';
import type { SiteData } from '../../../src/shared/types.ts';
import type { AskResponse, IntentModule } from '../../../src/assistant/contract.ts';
import { answer } from '../../../src/assistant/index.ts';
import allIntents from '../../../src/assistant/intents/index.gen.ts';
import { contextFor, trace } from '../../../src/assistant/pipeline.ts';
import { largeContext, largeData, realContext, today } from '../../fixtures/assistant.ts';

const ask = (question: string) => answer(largeData, question, { now: today });
const text = (response: AskResponse) => JSON.stringify(response);
/** Time on the processor, so that other programs on a busy machine do not count. */
const milliseconds = (run: () => unknown) => {
  const start = process.cpuUsage();
  run();
  const { user, system } = process.cpuUsage(start);
  return (user + system) / 1000;
};

/**
 * Each of these has one more dimension than a figure of the site: a company, a place, a unit, a
 * year, a reason. A figure would be an answer to another question.
 */
const dimensions = `
by Shell | for Chevron | from the Abadara field | in Rivers | in the Niger Delta | offshore
onshore | in Ghana | by contract | per well | per person | in 2025
last year | since January | this week | on 5 June | every Monday | before the war | next year
at night | from joint ventures | of Bonny Light | lost to theft | sold to China | below target
excluding Shell | minus royalties | above 2 million | twice | ranked | forecast | median
according to OPEC | without permits | near Lagos | under Abacha | via Forcados | versus Angola
compared with demand | and refining | why | who | in Q3 | in the first half | mid-June
in the US | US | in us | the UK | in the UAE | UAE | Ghanaian | for America | 🇬🇭 | in ₹
Shell | Angola | offshore Lagos | reserves | each country | which company | needed
growth | as a percentage | Total's | record | can | should | from | mean
by how much | in percent | month by month | monthly | annual | per month | a year | by quarter
peak | best | worst | top three | the second highest | on average | rising | fell
up or down | e don fall | above average | at least 1,000 | exceeded 2 million | how often | how many
how many months | which month | the share | doubled | range | rolling average | volatile | trend | chart
from highest to lowest | month-on-month | yoy | less than May | higher | is it high | too low
per barrel
how come | what caused it | what does it mean | defined | not counted | excluding June | not in June
except May and June | neither | no June | ignoring June | w/o June | leaving out June | but not June
minus May | less May | plus July | per annum | times 30 | sans June | how far below target
`
  .split(/[|\n]/)
  .map((item) => item.trim())
  .filter(Boolean);

/** The places in a question where the same words can stand. */
const shapes: ((words: string) => string)[] = [
  (words) => `What was crude oil production ${words} in June 2026?`,
  (words) => `crude oil production in June 2026 ${words}`,
  (words) => `${words} crude oil production in June 2026`,
  (words) => `${words} crude oil production, June 2026`,
  (words) => `${words} crude oil production in June 2026 please`,
  (words) => `${words}, what was crude oil production in June 2026?`,
  (words) => `Crude oil production in June 2026. ${words}`,
  (words) => `${words}. Crude oil production in June 2026`,
  (words) => `Crude oil production June 2026; ${words}`,
  (words) => `CRUDE OIL PRODUCTION ${words.toUpperCase()} IN JUNE 2026`,
  (words) => `Crude oil production in June 2026? No, ${words}`,
  (words) => `Kindly share crude oil production ${words} for June 2026`,
];
/** Those that ask for a calculation. An answer has to have made it. */
const calculations = new Map([
  ...['month by month', 'monthly', 'per month'].map((words) => [words, 'point'] as const),
  ['mean', 'mean'],
  ['on average', 'mean'],
  ...['at least 1,000', 'above 2 million', 'exceeded 2 million'].map(
    (words) => [words, 'compare'] as const,
  ),
  ...['in litres', 'in cubic metres', 'in million barrels'].map((words) => [words, 'sum'] as const),
  ...'growth|rising|fell|up or down|e don fall|trend|chart|month-on-month|yoy'
    .split('|')
    .map((words) => [words, 'difference'] as const),
  ['above average', 'compare'],
  ['less than May', 'compare'],
]);
const showsFigure = ({ kind, blocks }: AskResponse) =>
  kind === 'answer' || blocks.some(({ type }) => type === 'stat' || type === 'calc');

test('a question with a dimension that nobody understood is never answered', () => {
  assert.ok(dimensions.length > 130);
  const answered = dimensions.flatMap((dimension) =>
    shapes
      .map((shape) => shape(dimension))
      .filter((question) => {
        const reply = ask(question);
        return showsFigure(reply) && reply.query.operation !== calculations.get(dimension);
      }),
  );
  assert.deepEqual(answered, []);
  // The same questions without the dimension are answered, so it is the dimension that counts.
  for (const shape of shapes) assert.equal(ask(shape('')).kind, 'answer', shape(''));
});

test('a missing month does not hide a dimension that was left out', () => {
  // "No figure for December, the latest one is ..." would pass for a figure of Shell.
  for (const question of [
    "What was Shell's crude oil production in December 2026?",
    'Crude oil production in Ghana in January 2020',
    'Median crude oil production in January 2020',
  ]) {
    const response = ask(question);
    assert.equal(response.kind, 'not_covered', question);
    assert.match(response.interpretation, /did not understand .*, so it gives no figure/, question);
    assert.doesNotMatch(text(response), /kb\/d/, question);
  }
});

test('a refusal says why, also when no intent wanted the question', () => {
  const reasons: Record<string, RegExp> = {
    'crude oil production early 2026': /could not tell which months "early 2026" means/,
    'crude oil production in 2024/25': /could not tell which months "2024\/25" means/,
    'crude oil production by Shell early 2025': /did not understand "by Shell" and "early 2025"/,
    'crude oil production in all but June 2026': /did not understand "all but"/,
    'how heavy is water early 2025': /did not understand .*"early 2025"/,
  };
  for (const [question, reason] of Object.entries(reasons))
    assert.match(text(ask(question)).replaceAll('\\"', '"'), reason, question);
});

test('a refusal says that the figures are monthly when a day was asked for', () => {
  const day = ask('What was crude oil production on 5 June 2026?');
  assert.equal(day.kind, 'not_covered');
  assert.equal(day.title, 'The figures are for whole months');
  assert.match(day.interpretation, /because "5 June 2026" is not a whole month\./);
  assert.match(text(day), /The figures are monthly, so there is none for/);
  // The month of that day can be asked for, in words that the assistant understands.
  const [, question = ''] = /ask \\"(.*?)\\"/.exec(text(day)) ?? [];
  assert.equal(question, 'What is the figure for crude oil only in June 2026?');
  assert.equal(ask(question).kind, 'answer');

  assert.match(
    ask('crude oil production this week and yesterday').interpretation,
    /"this week" and "yesterday" are not whole months\./,
  );
  // What else was not understood is still named.
  const both = ask('crude oil production by Shell yesterday');
  assert.match(both.interpretation, /did not understand "by Shell" and "yesterday"/);
  assert.match(text(both), /The figures are monthly, so there is none for \\"yesterday/);
  // Without a measure there are no figures to speak of.
  assert.doesNotMatch(text(ask('Who visited Abadara field yesterday?')), /monthly/);
});

test('a refusal speaks of a figure only when one was asked for, and links what it knows', () => {
  const figure = ask('crude oil production by Shell');
  assert.match(figure.interpretation, /gives no figure\.$/);
  const other = ask('What is the filing fee for Abadara field in 2025?');
  assert.match(other.interpretation, /no exact answer to “filing fee 2025”/);
  assert.doesNotMatch(other.interpretation, /figure/);
  assert.deepEqual(other.links[0], {
    label: 'See the map record "Abadara field"',
    href: '/map?asset=asset-001',
  });
});

test('a question about something else says so, and an empty one gets help', () => {
  const other = ask('Best jollof recipe');
  assert.equal(other.kind, 'not_covered');
  assert.match(other.interpretation, /"Best jollof recipe"/);
  for (const question of ['', '   ', '?!', '🙂', 'please can you tell me', 'hello', 'Thank you!'])
    assert.equal(ask(question).kind, 'help', question);
});

/** Finds a place on the map. Stands for the module that will do this. */
const where: IntentModule = {
  priority: 1,
  score: (question) => {
    const uses = question.spans.filter(
      (span) => span.type === 'entity' || (span.type === 'question' && span.value.word === 'where'),
    );
    return uses.some(({ type }) => type === 'entity')
      ? { score: 0.9, reason: 'place', uses }
      : null;
  },
  run: ({ spans }) => ({
    kind: 'answer',
    title: 'A place',
    reading: 'A place.',
    query: { intent: 'asset', operation: 'locate', measures: [], periods: [], entities: [] },
    blocks: [{ type: 'text', label: 'Place', text: spans.map(({ surface }) => surface).join() }],
  }),
};

test('a word that could be two others leads to a choice between complete questions', () => {
  const data: SiteData = {
    ...largeData,
    assets: ['Kolanda', 'Kolando'].map((name, index) => ({
      ...(largeData.assets[index] as (typeof largeData.assets)[0]),
      id: `kolan-${index}`,
      name,
      aliases: [],
    })),
  };
  const ask = (question: string, intents?: Record<string, IntentModule>) =>
    trace(question, contextFor(data, today), intents ? { intents } : {}).response;
  const response = ask('Where is Koland?', { where });
  assert.equal(response.kind, 'clarify');
  assert.deepEqual(
    response.options?.map((option) => option.question),
    ['Where is Kolanda?', 'Where is Kolando?'],
  );
  // The assistant never offers a question that it cannot answer itself.
  assert.equal(ask('Where is Koland?', {}).kind, 'not_covered');
  assert.equal(ask('Where is Koland and why?', { where }).kind, 'not_covered');
});

test('a question back offers only questions that work', () => {
  const offers = (...questions: string[]): IntentModule => ({
    priority: 0,
    score: ({ tokens }) =>
      tokens.length === 1 ? { score: 0.9, reason: '', uses: [], words: [0] } : null,
    run: () => ({
      kind: 'clarify',
      title: 'Which one?',
      reading: 'It could be several things.',
      query: { intent: 'none', operation: 'none', measures: [], periods: [], entities: [] },
      options: questions.map((question) => ({ label: question, question })),
    }),
  });
  const run = (...questions: string[]) =>
    trace('something', largeContext, {
      intents: { figure: allIntents.figure, other: offers(...questions) },
    });
  const good = ['crude oil in June 2026', 'gas production in June 2026'];
  assert.deepEqual(run(...good, 'crude oil of Mars').dropped, [
    { label: 'crude oil of Mars', question: 'crude oil of Mars' },
  ]);
  assert.equal(run(...good, 'crude oil of Mars').response.options?.length, 2);
  // One is no choice, so the reply is a refusal.
  const one = run('crude oil in June 2026', 'crude oil of Mars');
  assert.equal(one.response.kind, 'not_covered');
  assert.equal(one.response.options, undefined);
});

test('the same question always gets the same answer, and the data stays as it is', () => {
  const before = JSON.stringify(largeData);
  const questions = ['crude oil in June', 'rigs', 'oil by Shell', 'hello'];
  const first = questions.map((question) => text(ask(question)));
  assert.deepEqual(
    questions.map((question) => text(ask(question))),
    first,
  );
  assert.equal(JSON.stringify(largeData), before);
});

test('the day of the question decides what a month means', () => {
  const at = (now: string) => answer(largeData, 'crude oil in August', { now }).query.periods;
  assert.deepEqual(at('2026-12-23'), ['2026-08']);
  assert.deepEqual(at('2026-07-31'), ['2025-08']);
  assert.equal(contextFor(largeData, today), largeContext);
});

test('a mistake in the assistant is thrown, or reported when somebody listens', () => {
  const broken = { ...largeData, series: null } as unknown as SiteData;
  assert.throws(() => answer(broken, 'crude oil', { now: today }), TypeError);
  const errors: unknown[] = [];
  const response = answer(broken, 'crude oil', {
    now: today,
    onError: (error) => errors.push(error),
  });
  assert.equal(errors.length, 1);
  assert.equal(response.kind, 'not_covered');
  assert.ok(!text(response).includes('TypeError'));
});

test('a trace shows how a question was read', () => {
  const { question, candidates, verdict } = trace('crude oil in Agust', largeContext);
  assert.deepEqual(
    question.spans.map((span) => span.type),
    ['measure', 'period'],
  );
  assert.equal(candidates[0]?.name, 'figure');
  assert.equal(verdict.stopped, undefined);
});

/** The longest question that the worker accepts. */
const limit = 420;
const fill = (piece: string) => piece.repeat(Math.ceil(limit / piece.length)).slice(0, limit);

test('questions are read fast, whatever they hold', () => {
  const ordinary = [
    'What was crude oil production in June 2026?',
    'how much petrol did Nigeria import in the month of June 2026 by ship',
    'share of gas flared in May 2026',
    'Where is the Abadara field and who runs it?',
  ];
  const hostile = [
    ...[
      'a',
      'oil ',
      'gas production ',
      'June 2026 ',
      '1,',
      '1.',
      "'s",
      'a.',
      '-',
      'and ',
      '\u0301',
    ],
    ...['%', '₦', '+', '\ufdfa', 'gas share ', 'gas to ', 'Abadra ', 'share of gas sold locally '],
    ...['Q1 ', 'from may to ', 'last year and ', '? how much oil', 'in Port Harcourt '],
    ...['qzxw ', 'prodction ', 'crude and condensate ', 'share of gas ', 'e\u0301\u0302', '🙂'],
  ].map(fill);
  const time = (question: string) => milliseconds(() => ask(question));
  const median = (values: number[]) => values.toSorted((a, b) => a - b)[values.length >> 1] ?? 0;
  for (const question of [...ordinary, ...hostile]) ask(question);
  // Generous, because machines differ. docs/assistant.md has measured times.
  for (const question of ordinary)
    assert.ok(median(Array.from({ length: 15 }, () => time(question))) < 5, question);
  for (const question of hostile)
    assert.ok(median(Array.from({ length: 5 }, () => time(question))) < 50, question.slice(0, 20));
});

test('getting ready for a dataset of the expected size is fast', () => {
  // The first question to a new worker waits for this. Generous like the limits above.
  const times = Array.from({ length: 6 }, () =>
    milliseconds(() => contextFor({ ...largeData }, today)),
  );
  assert.ok(Math.min(...times) < 50, `${times.map(Math.round).join(', ')} ms`);
});

test('no word breaks the assistant, not even one that every object in JavaScript has', () => {
  const words = [Object, Array, String, Function, Map]
    .flatMap(({ prototype }) => Object.getOwnPropertyNames(prototype))
    .concat('__proto__', 'prototype', 'undefined', 'null', 'NaN', 'true');
  for (const word of new Set(words))
    for (const question of [
      word,
      `what is ${word}?`,
      `${word}'s oil production in June 2026`,
      `oil production per ${word} in 5 ${word}`,
    ])
      for (const context of [largeContext, realContext])
        assert.ok(answer(context.data, question, { now: today }).title, question);
});
