import assert from 'node:assert/strict';
import test from 'node:test';
import type { Context } from '../../../../src/assistant/contract.ts';
import { recordsOf, type NamedKindId } from '../../../../src/shared/kinds.ts';
import { contextFor, readAndTag } from '../../../../src/assistant/pipeline.ts';
import { spansOf } from '../../../../src/assistant/taggers/span.ts';
import { subjects } from '../../../../src/assistant/taggers/topics/subjects.ts';
import { realContext, today } from '../../../fixtures/assistant.ts';
import { both, covered, uncovered } from '../../../fixtures/subjects.ts';

const { data } = realContext;
const known = new Set(data.topics.map(({ id }) => id));

/** The topics in a question, in the order of the data. */
const topicsOf = (text: string, context: Context = realContext): string[] => {
  const found = new Set(
    spansOf(readAndTag(text, context), 'topic').flatMap(({ value }) => value.ids),
  );
  return context.data.topics.map(({ id }) => id).filter((id) => found.has(id));
};

/** Whether the question has the whole name of one measure, which a topic gives way to. */
const hasMeasure = (text: string): boolean =>
  spansOf(readAndTag(text, realContext), 'measure').some(
    ({ value }) => value.ids.length === 1 && !value.partial,
  );

const show = (text: string, ids: readonly string[]) => `${text} -> ${ids.join(', ') || 'none'}`;

test('a question about a subject that the site does not cover has its topic', () => {
  const wrong: string[] = [];
  for (const [id, { plain, hard }] of Object.entries(uncovered)) {
    assert.ok(hard.length, id);
    // Some subjects leave the data when figures arrive, and others come with new pages.
    const expected = known.has(id) ? id : '';
    for (const text of [...plain, ...hard]) {
      const found = topicsOf(text);
      if (found.join() !== expected && !(found.length === 0 && hasMeasure(text)))
        wrong.push(`${id}: ${show(text, found)}`);
    }
  }
  assert.deepEqual(wrong, []);
});

test('half of the list is hard', () => {
  const lists = Object.values(uncovered);
  const plain = lists.flatMap((list) => list.plain).length;
  const hard = lists.flatMap((list) => list.hard).length;
  assert.ok(hard >= plain, `${plain} plain, ${hard} hard`);
});

test('a question that the site can answer has no topic', () => {
  const wrong = Object.values(covered)
    .flat()
    .map((text) => ({ text, found: topicsOf(text) }))
    .filter(({ found }) => found.length);
  assert.deepEqual(
    wrong.map(({ text, found }) => show(text, found)),
    [],
  );
});

test('a question about two subjects has both topics', () => {
  for (const [text, ids] of Object.entries(both))
    assert.deepEqual(topicsOf(text).sort(), ids.filter((id) => known.has(id)).sort(), text);
});

test('questions about the records of the site have no topic', () => {
  const asks: Partial<Record<NamedKindId, string[]>> = {
    asset: ['Where is _?', 'who owns _'],
    route: ['How do I start _?', 'permits for _'],
    measure: ['What was _ in June 2026?', 'Did _ fall in July?'],
    term: ['What is _?', 'what does _ mean'],
    layer: ['list _', 'which _ are in Delta State'],
    event: ['when is _'],
  };
  for (const [kind, questions] of Object.entries(asks)) {
    const names = recordsOf(data, kind as NamedKindId).flatMap((record) => record.names);
    assert.ok(names.length, kind);
    for (const name of names)
      for (const question of questions) {
        const text = question.replace('_', name);
        assert.deepEqual(topicsOf(text), [], text);
      }
  }
});

test('a topic gives way to a measure with the same words, and stays when it says more', () => {
  const [series] = data.series;
  assert.ok(series);
  const more = contextFor(
    {
      ...data,
      series: [
        ...data.series,
        { ...series, id: 'made-up-exports', name: 'Condensate exports', aliases: [] },
        { ...series, id: 'made-up-imports', name: 'Kerosene imports', aliases: [] },
      ],
    },
    today,
  );
  for (const text of ['condensate exports in June 2026', 'how much kerosene did we import in June'])
    assert.deepEqual(topicsOf(text, more), [], text);
  assert.deepEqual(topicsOf('which company imports kerosene', more), ['imports']);
  assert.deepEqual(topicsOf('who buys our condensate exports', more), ['exports']);
});

test('the way a question is written makes no difference', () => {
  const texts = [
    'How much is petrol now?',
    'Which state produces the most oil?',
    'who owns OML 17',
  ];
  for (const text of texts) {
    const expected = topicsOf(text);
    assert.equal(expected.length, 1, text);
    for (const other of [
      text.toUpperCase(),
      text.toLowerCase(),
      text.replace(/\b[a-z]/g, (letter) => letter.toUpperCase()),
      `Good morning. ${text} Thank you!`,
    ])
      assert.deepEqual(topicsOf(other), expected, other);
  }
});

test('a word that the question before needs belongs to it', () => {
  assert.deepEqual(topicsOf('Oil production fell in July. Why?'), ['causes']);
  assert.deepEqual(topicsOf('Production dropped in July. What drove it?'), ['causes']);
  assert.deepEqual(topicsOf('What was oil production in July? Which gas plants are in Delta?'), []);
});

test('the quota of a month that the site has is no topic', () => {
  const reason = data.topics.find(({ id }) => id === 'opec-quota')?.reason ?? '';
  const [, month, year] = /([A-Z][a-z]+) (20\d\d)/.exec(reason) ?? [];
  assert.ok(month && year, 'the reason names a month');
  assert.deepEqual(topicsOf(`What was the OPEC quota in ${month} ${year}?`), []);
  assert.deepEqual(topicsOf(`What was the OPEC quota in ${month} ${Number(year) - 1}?`), [
    'opec-quota',
  ]);
});

test('every entry in subjects.ts is for a topic in the data', () => {
  // Price figures replace the one, and the other comes with the page on how spills are counted.
  const changing = ['crude-prices', 'oil-spills'];
  assert.deepEqual(
    subjects.map(({ id }) => id).filter((id) => !known.has(id) && !changing.includes(id)),
    [],
  );
});

test('a long question takes little time', () => {
  const text = 'how much can oil company make for gas in delta and rivers '.repeat(9).slice(0, 500);
  readAndTag(text, realContext);
  const times = Array.from({ length: 5 }, () => {
    const start = process.cpuUsage();
    readAndTag(text, realContext);
    return process.cpuUsage(start).user / 1000;
  });
  assert.ok(Math.min(...times) < 50, `${times.map(Math.round).join(', ')} ms`);
});
