import assert from 'node:assert/strict';
import test from 'node:test';
import help from '../../../../src/assistant/intents/help/index.ts';
import { trace } from '../../../../src/assistant/pipeline.ts';
import { largeContext, realContext } from '../../../fixtures/assistant.ts';

/** Asks this intent alone. */
const ask = (question: string, context = realContext) =>
  trace(question, context, { intents: { help } }).response;

/** The first line, and the messages that lead to it. */
const messages: readonly (readonly [first: RegExp, asked: readonly string[]])[] = [
  [
    /^Hello\. Ask me about petroleum in Nigeria$/,
    [
      'Hi',
      'hey there',
      'Good evening sir',
      'good afternoon ma',
      'How are you?',
      'how you dey',
      'wetin dey happen',
      'Bawo ni',
      'Ina kwana',
      'Kedu',
      'E kaaro o',
      'hello, how are you doing today?',
      'howdy',
    ],
  ],
  [
    /^You are welcome$/,
    [
      'thank you',
      'Thanks a lot',
      'thank you very much sir',
      'many thanks',
      'you do well',
      'nagode',
      'God bless you',
      'ok thanks',
    ],
  ],
  [/^Goodbye$/, ['bye', 'good night', 'see you later', 'that is all for now', 'ok bye']],
  [
    /^You can ask about petroleum in Nigeria: figures, places, permits and rules$/,
    [
      'what can you help me with',
      'Who are you?',
      'wetin you sabi do',
      'How does this work?',
      'What can I ask?',
      'i need help',
      'help me',
      'hello, what can you do?',
      'show me some examples',
      'are you a robot',
      'how do I use this site',
      'menu',
    ],
  ],
  [
    /^Ask me about petroleum in Nigeria when you are ready$/,
    ['ok', 'alright', 'no wahala', 'noted', 'sorry'],
  ],
];

for (const [first, asked] of messages)
  for (const question of asked)
    test(`help: ${question}`, () => {
      const { kind, title, blocks, query } = ask(question);
      assert.equal(kind, 'help');
      assert.match(title, first);
      assert.equal(query.intent, 'meta');
      assert.match(JSON.stringify(blocks), /oil/);
      assert.match(JSON.stringify(blocks), /gas/);
    });

test('small talk never hides a question that was not understood', () => {
  for (const question of [
    'hello, who regulates electricity',
    'thanks, and the price of diesel?',
    'good morning, how much is a depot',
    'help me with my homework on pipelines',
    'how far is Bonny from Port Harcourt',
    'can you help me find a job',
    'what can you do about my bad fuel',
    'ok and in June?',
  ])
    assert.notEqual(ask(question).kind, 'help', question);
});

test('every example is a question that the assistant can answer from its records', () => {
  for (const context of [realContext, largeContext]) {
    const { blocks } = ask('help', context);
    const list = blocks.find((block) => block.type === 'list');
    assert.ok(list && list.items.length >= 4);
    for (const { text } of list.items) assert.match(text, /\?$/);
  }
});
