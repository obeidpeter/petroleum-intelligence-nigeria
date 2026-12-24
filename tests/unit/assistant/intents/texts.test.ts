// Every question of tests/fixtures/texts.ts, asked of the glossary and of the content together:
// both look in the same texts, and which of them answers is part of the result.
import assert from 'node:assert/strict';
import test from 'node:test';
import calendar from '../../../../src/assistant/intents/calendar/index.ts';
import content from '../../../../src/assistant/intents/content/index.ts';
import glossary from '../../../../src/assistant/intents/glossary/index.ts';
import { contextFor, trace } from '../../../../src/assistant/pipeline.ts';
import type { AskResponse, Block } from '../../../../src/assistant/contract.ts';
import { realContext, today } from '../../../fixtures/assistant.ts';
import * as questions from '../../../fixtures/texts.ts';

const { data } = realContext;
const ask = (question: string, day = today): AskResponse =>
  trace(question, day === today ? realContext : contextFor(data, day), {
    intents: { calendar, glossary, content },
  }).response;

/** What a visitor reads in a block, in small letters. */
const wordsIn = (block: Block | undefined): string =>
  JSON.stringify(block ?? '', (_, value: unknown) =>
    typeof value === 'number' ? value.toLocaleString('en-NG') : value,
  ).toLowerCase();

const check = (item: questions.OwnQuestion): string[] => {
  const response = ask(item.q, item.on);
  const wanted = (words: typeof item.first) =>
    [words ?? []]
      .flat()
      .map((it) => (typeof it === 'function' ? it(data) : (it as string)).toLowerCase());
  const [first] = response.blocks;
  const all = [response.interpretation, ...response.blocks.map(wordsIn)].join(' ').toLowerCase();
  const cited = ([source, locator = '']: NonNullable<typeof item.cites>) =>
    response.citations.some(
      ({ id, locators }) =>
        id === source && [...(locators ?? []), ''].some((it) => it.includes(locator)),
    );
  return [
    response.kind === (item.kind ?? 'answer') ? [] : `kind ${response.kind}`,
    wanted(item.first).filter((words) => !wordsIn(first).includes(words)),
    wanted(item.says).filter((words) => !all.includes(words)),
    (item.never ?? []).filter((words) => all.includes(words.toLowerCase())),
    (item.about ?? []).filter((id) => !response.query.entities.includes(id)),
    !item.cites || cited(item.cites) ? [] : `source ${item.cites.join()}`,
  ]
    .flat()
    .map((fault) => `${item.q}: ${fault}`);
};

for (const [name, list] of Object.entries(questions))
  if (name !== 'traps')
    test(`${name}: the answer stands first, with its conditions and its source`, () => {
      assert.ok(list.length > 30, `${list.length} questions`);
      assert.deepEqual((list as readonly questions.OwnQuestion[]).flatMap(check), []);
    });

test('what the texts only come near to is not answered', () => {
  const answered = questions.traps.filter((question) => ask(question).kind === 'answer');
  assert.deepEqual(answered, []);
});

test('every answer names a source and a page, and stands in one of the two intents', () => {
  for (const { q, on } of [...questions.guideQuestions, ...questions.calendarQuestions]) {
    const { kind, citations, links, query } = ask(q, on);
    if (kind !== 'answer') continue;
    assert.ok(citations.length, q);
    assert.ok(
      links.some(({ href }) => href.startsWith('#')),
      q,
    );
    assert.match(query.intent, /^(glossary|content)$/, q);
  }
});
