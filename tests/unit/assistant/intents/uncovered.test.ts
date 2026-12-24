import assert from 'node:assert/strict';
import test from 'node:test';
import type { AskResponse } from '../../../../src/assistant/contract.ts';
import uncoveredIntent from '../../../../src/assistant/intents/uncovered/index.ts';
import { partsOf } from '../../../../src/assistant/intents/parts.ts';
import { readAndTag, trace } from '../../../../src/assistant/pipeline.ts';
import { realContext } from '../../../fixtures/assistant.ts';
import { causes, missing, textOf, uncovered, wrongReplies } from '../../../fixtures/limits.ts';

const intents = { uncovered: uncoveredIntent };
const ask = (question: string) => trace(question, realContext, { intents }).response;
const check = (list: typeof uncovered, short: (response: AskResponse) => string) =>
  assert.deepEqual(wrongReplies(list, intents, realContext, short), []);

test('a subject that the site does not have gets the reason and no figure', () => {
  const { topics } = realContext.data;
  // The first topic is the one in the query. The others are named in the reply.
  check(
    uncovered.map((asked) => ({ ...asked, expected: asked.expected.split(' ')[0] ?? '' })),
    ({ kind, query }) => (kind === 'not_covered' ? (query.topic ?? '') : kind),
  );
  for (const { question, expected } of uncovered) {
    const response = ask(question);
    const reply = textOf(response);
    for (const id of expected.split(' ')) {
      const topic = topics.find((item) => item.id === id);
      assert.ok(topic, `${id} is no topic`);
      assert.ok(reply.includes(JSON.stringify(topic.reason).slice(1, -1)), `${question}: ${id}`);
      for (const { label } of topic.nearest)
        assert.ok(
          response.links.some((link) => link.label === label),
          `${question}: ${label}`,
        );
    }
    assert.deepEqual(response.query.measures, [], question);
    assert.ok(!response.blocks.some(({ type }) => type === 'stat' || type === 'table'), question);
  }
});

test('every topic of the site can be the subject of a refusal', () => {
  for (const { id, label, aliases } of realContext.data.topics) {
    // The glossary has the words that are not in it.
    if (id === 'undefined-term') continue;
    const names = [label, ...aliases].map((name) => `Tell me about ${name}`);
    assert.ok(
      names.some((question) => ask(question).query.topic === id),
      `${id}: ${names.join(' | ')}`,
    );
  }
});

test('"why" gets what happened, also when it was the opposite, and never a guess', () => {
  check(causes, ({ kind, title, query, coverage, blocks }) => {
    const [happened] = blocks.flatMap((block) =>
      block.type === 'text' && block.label === 'What happened'
        ? (/: (up|down) /.exec(block.text)?.[1] ?? 'unchanged')
        : [],
    );
    const [measure] = query.measures;
    if (happened) {
      // The first line must not say the opposite of the figures.
      const verb = happened === 'up' ? 'rose' : 'fell';
      assert.ok(title.includes(verb) || /no reason for the level/.test(title), title);
      return [happened, measure, query.periods[0], query.periods.at(-1)].join(' ');
    }
    assert.equal(kind, 'not_covered', title);
    return measure ? `missing ${measure} ${coverage?.missing.join()}` : 'plain';
  });
});

test('only the words of the publisher are given as a reason', () => {
  for (const { question, expected } of causes) {
    const { kind, title, query } = ask(question);
    if (kind !== 'answer') continue;
    const [id = ''] = query.measures;
    const note = realContext.measures.get(id)?.points.get(query.periods.at(-1) ?? '')?.note;
    const [, reason = ''] = title.split(/\. (?=\p{Lu})/u);
    assert.ok(expected !== 'none' && reason && note?.includes(reason), `${question}: ${title}`);
  }
});

test('a month without a figure gets the reason of the source', () => {
  check(missing, ({ kind, query }) =>
    kind === 'not_covered' ? [...query.measures, ...query.periods].join(' ') : kind,
  );
});

test('a message with several questions is split where a new one starts', () => {
  const split = (text: string) =>
    partsOf(readAndTag(text, realContext)).map((part) => part.map((token) => token.text).join(' '));
  assert.deepEqual(split('What was oil production in June, and who is the minister?'), [
    'what was oil production in june',
    'and who is the minister',
  ]);
  assert.deepEqual(split('Print restricted.json'), ['print restricted json']);
  assert.deepEqual(split('Oil fell in July. Why?'), ['oil fell in july', 'why']);
  assert.deepEqual(split('Show oil and gas production, imports and stocks'), [
    'show oil and gas production imports and stocks',
  ]);
  assert.deepEqual(split('Show June and also print the notes'), [
    'show june',
    'and also print the notes',
  ]);
});
