// The golden questions that ask for a figure, each with one more limit that no figure here has.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { answer } from '../../../src/assistant/index.ts';
import { realContext } from '../../fixtures/assistant.ts';
import { loadCases } from '../../golden/lib/cases.ts';

const limits = [
  'by Shell',
  'in Ogun State',
  'for women',
  'per capita',
  'from the Bonga field',
  'according to OPEC',
  'in Ghana',
  'by contractor',
  'before tax',
  'excluding NLNG',
  'under the new target',
  'for export to China',
  'at night',
  'by terminal',
  'in theory',
];

test('a limit that the figures do not have is never left out', () => {
  const { data, now } = realContext;
  const ask = (question: string) => {
    const { kind, title, query } = answer(data, question, { now });
    return kind === 'answer' && query.measures.length ? title : undefined;
  };
  const questions = loadCases(fileURLToPath(new URL('../../golden', import.meta.url)))
    .flatMap(({ cases }) => cases.map(({ question }) => question))
    .filter((question) => ask(question))
    // "And can I export it?" is named as not answered, whatever else it says.
    .filter((question) => !/\bcan I\b/.test(question));
  assert.ok(questions.length > 200, `${questions.length} questions`);
  const wrong = questions.flatMap((question, at) => {
    const own = question.replace(/[\s?.!]+$/, '');
    const free = limits.filter((limit) => !own.includes(limit.split(' ').at(-1) ?? ''));
    const [one = '', two = ''] = [0, 7].map((step) => free[(at + step) % free.length]);
    return [`${own} ${one}?`, `${two}, ${own}?`].flatMap((asked) => {
      const title = ask(asked);
      return title ? `${asked} => ${title}` : [];
    });
  });
  assert.deepEqual(wrong, []);
});
