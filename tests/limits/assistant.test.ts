// How long the assistant takes. The tests stand apart from its unit tests, which run many at once and
// make every time longer. docs/assistant.md has measured times.
import assert from 'node:assert/strict';
import test from 'node:test';
import { answer } from '../../src/assistant/index.ts';
import { contextFor, readAndTag, trace } from '../../src/assistant/pipeline.ts';
import { largeData, realContext, today } from '../fixtures/assistant.ts';
import { businessIntents } from '../fixtures/business-answers.ts';
import * as business from '../fixtures/business.ts';

const ask = (question: string) => answer(largeData, question, { now: today });
/** Time on the processor, so that other programs on a busy machine do not count. */
const milliseconds = (run: () => unknown) => {
  const start = process.cpuUsage();
  run();
  const { user, system } = process.cpuUsage(start);
  return (user + system) / 1000;
};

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
  // Other programs on the same machine make a time longer and never shorter, so the least counts.
  const best = (question: string) =>
    Math.min(...Array.from({ length: 15 }, () => milliseconds(() => ask(question))));
  for (const question of [...ordinary, ...hostile]) ask(question);
  // Generous, because machines differ. docs/assistant.md has measured times.
  for (const question of ordinary) assert.ok(best(question) < 5, question);
  for (const question of hostile) assert.ok(best(question) < 50, question.slice(0, 20));
});

test('getting ready for a dataset of the expected size is fast', () => {
  // The first question to a new worker waits for this. Generous like the limits above.
  const times = Array.from({ length: 6 }, () =>
    milliseconds(() => contextFor({ ...largeData }, today)),
  );
  assert.ok(Math.min(...times) < 50, `${times.map(Math.round).join(', ')} ms`);
});

test('getting the names of the site ready is fast', () => {
  // The first question prepares a part of them itself. A slow machine needs up to 70 ms.
  const times = Array.from({ length: 10 }, () =>
    milliseconds(() => {
      const context = contextFor({ ...realContext.data }, today);
      readAndTag('Is the Port Harcourt refinery in Rivers working?', context);
    }),
  );
  assert.ok(Math.min(...times) < 100, `${times.map(Math.round).join(', ')} ms`);
});

test('the topics of a long question are found fast', () => {
  const text = fill('how much can oil company make for gas in delta and rivers ');
  const times = Array.from({ length: 6 }, () => milliseconds(() => readAndTag(text, realContext)));
  assert.ok(Math.min(...times) < 50, `${times.map(Math.round).join(', ')} ms`);
});

test('a question about a business takes a few milliseconds', () => {
  const questions = Object.values(business)
    .flat()
    .map((it) => (typeof it === 'string' ? it : it.ask));
  const run = () =>
    milliseconds(() => {
      for (const question of questions) trace(question, realContext, { intents: businessIntents });
    }) / questions.length;
  run();
  const time = Math.min(run(), run());
  assert.ok(time < 5, `${time.toFixed(2)} ms`);
});
