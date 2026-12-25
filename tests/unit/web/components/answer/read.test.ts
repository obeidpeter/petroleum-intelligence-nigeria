// An answer is read before it is shown. Whatever its form, no words get lost and nothing breaks.
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  questionsIn,
  readAnswer,
  type ReadAnswer,
} from '../../../../../src/web/components/answer/read.ts';

const known = {
  kind: 'answer',
  title: 'Oil: 5 kb/d',
  interpretation: 'Oil, May 2025.',
  query: {
    intent: 'series',
    operation: 'point',
    confidence: 'high',
    measures: ['oil'],
    periods: ['2025-05'],
  },
  blocks: [
    {
      type: 'stat',
      label: 'Oil',
      value: 5,
      unit: 'kb/d',
      digits: 2,
      period: '2025-05',
      status: 'reported',
    },
    { type: 'text', label: 'Method', text: 'Added up.' },
    { type: 'calc', label: 'Change', text: '5 − 4 = 1', value: 1, unit: 'kb/d', digits: 0 },
    { type: 'list', label: 'Fields', items: [{ text: 'Bonny', href: '/map/a' }, { text: 'Edo' }] },
    {
      type: 'table',
      label: 'By month',
      columns: [
        { label: 'Month', kind: 'month' },
        { label: 'Oil', kind: 'number', unit: 'kb/d', digits: 2 },
      ],
      rows: [
        ['2025-05', 5],
        ['2025-06', null],
      ],
    },
  ],
  coverage: { text: 'One month is missing.', used: 1, expected: 2, missing: ['2025-06'] },
  citations: [
    {
      id: 'a',
      title: 'A table',
      url: 'https://a.example/',
      period: '2025',
      checkedOn: '2025-07-01',
      locators: ['Page 1'],
    },
  ],
  links: [{ label: 'See oil', href: '/explore' }],
  options: [{ label: 'Gas', question: 'How much gas?' }],
};

const read = (json: unknown): ReadAnswer => readAnswer(json) ?? assert.fail('nothing was read');
/** Every text in an answer, wherever it stands. */
const said = (json: unknown): string => JSON.stringify(read(json));

test('an answer in the known form is read as it is', () => {
  const { confidence, ...query } = known.query;
  assert.equal(confidence, 'high');
  assert.deepEqual(read(known), { ...known, query });
});

test('an answer that was read can be read again, as the memory of the tab does', () => {
  for (const json of [
    known,
    { title: 'A', later: 'More words', blocks: [{ type: 'x', a: 'B c' }] },
  ])
    assert.deepEqual(read(JSON.parse(JSON.stringify(read(json)))), read(json));
});

test('a kind that the page does not know is shown like an answer', () => {
  assert.equal(read({ ...known, kind: 'forecast' }).kind, 'answer');
  assert.equal(read({ ...known, kind: 'denied' }).kind, 'denied');
});

test('a block that the page does not know shows its words', () => {
  const words = ['A new block', 'First words', 'second words', 'in a list', 'May 2025', '12.5'];
  const text = said({
    title: 'A',
    blocks: [
      {
        type: 'timeline',
        id: 'x-1',
        label: words[0],
        steps: [{ name: words[1], more: { deep: words[2] } }, words[3]],
        month: '2025-05',
        amount: 12.5,
        icon: 'not shown',
      },
    ],
  });
  for (const word of words) assert.ok(text.includes(word), word);
  assert.doesNotMatch(text, /not shown|x-1/);
});

test('a known block in another form shows its words and not an empty place', () => {
  for (const [block, words] of [
    [{ type: 'stat', label: 'Oil', value: '5 to 6', unit: 'kb/d' }, ['Oil', '5 to 6']],
    [{ type: 'stat', label: 'Oil', value: null, note: 'Not published' }, ['Oil', 'Not published']],
    [{ type: 'text', label: 'Why', texts: ['One.', 'Two.'] }, ['Why', 'One.', 'Two.']],
    [{ type: 'table', label: 'T', columns: ['A'], rows: [['x', 'lost?']] }, ['T', 'lost?']],
    [{ type: 'list', label: 'L', items: [['a', 'b'], 7, { name: 'c d' }] }, ['a, b', '7', 'c d']],
    [{ type: 'calc', label: 'C', steps: ['1 + 1', '= 2'] }, ['1 + 1', '= 2']],
    ['Only words', ['Only words']],
  ] as const) {
    const text = said({ title: 'A', blocks: [block] });
    for (const word of words) assert.ok(text.includes(word), `${JSON.stringify(block)}: ${word}`);
  }
});

test('a field that the page does not know shows its words, wherever it stands', () => {
  for (const place of ['', 'blocks', 'coverage', 'citations', 'links', 'options'] as const) {
    const json = JSON.parse(JSON.stringify(known)) as Record<string, unknown>;
    const part = place ? json[place] : json;
    const target = Array.isArray(part) ? (part[0] as object) : (part as object);
    Object.assign(target, { remark: 'A new remark' });
    assert.ok(said(json).includes('A new remark'), place);
  }
  // What only a program reads is no text.
  assert.doesNotMatch(said({ ...known, version: 'v2.1', traceId: 'ab-12' }), /v2\.1|ab-12/);
});

test('only what is certainly a code is taken for one', () => {
  const block = (name: string) => ({ title: 'A', blocks: [{ type: 'new', label: 'B', name }] });
  for (const word of ['non-associated', 'kb/d', '12.5', '5-6', 'gas', '24-hour', 'and/or'])
    assert.ok(said(block(word)).includes(word), word);
  for (const code of ['asset/bonga', 'https://a.example/', 'v2.1', '/map', 'a_b', 'x-1'])
    assert.ok(!said(block(code)).includes(code), code);
  // A cell is shown whatever it looks like.
  const table = { type: 'table', label: 'T', columns: ['A'], rows: [['x-1']] };
  assert.ok(said({ title: 'A', blocks: [table] }).includes('x-1'));
});

test('missing parts are empty, and a missing title is made up for', () => {
  const { title, blocks, citations, links, options } = read({ interpretation: 'Oil.' });
  assert.deepEqual([title, blocks, citations, links, options], ['Oil.', [], [], [], []]);
  assert.equal(read({ blocks: [{ type: 'stat', label: 'Gas', value: 1 }] }).title, 'Gas');
});

test('something without any words is no answer', () => {
  for (const json of [undefined, null, '', 'text', 5, [], {}, { title: ' ' }, { blocks: 'x' }])
    if (json === undefined || typeof json !== 'object' || Array.isArray(json) || json === null)
      assert.equal(readAnswer(json), undefined, JSON.stringify(json));
  assert.equal(readAnswer({}), undefined);
  assert.equal(readAnswer({ title: ' ', kind: 'answer' }), undefined);
});

test('values that no program would write do not break the page', () => {
  const odd = [null, 0, '', 'x', [], {}, [null], [[[]]], { type: null }, Number.NaN, true];
  for (const name of Object.keys(known))
    for (const value of odd) readAnswer({ ...known, [name]: value });
  for (const value of odd) {
    readAnswer({ ...known, blocks: [value, { type: 'table', rows: value, columns: value }] });
    readAnswer({
      ...known,
      blocks: [
        { type: 'list', items: value },
        { type: 'stat', value },
      ],
    });
  }
});

test('questions in the text of a refusal are found', () => {
  assert.deepEqual(questionsIn('Ask "What is the figure for oil in June?" or “Who owns it?”.'), [
    'What is the figure for oil in June?',
    'Who owns it?',
  ]);
  assert.deepEqual(questionsIn('Bonny Light. Ask: What does it cost?'), ['What does it cost?']);
  // A refusal may offer how the question was read. That is one question, to its last word.
  assert.deepEqual(
    questionsIn('Did you mean: What was crude oil (Central Bank) from March to November 2026?'),
    ['What was crude oil (Central Bank) from March to November 2026?'],
  );
  for (const text of ['Is that so?', 'The word "Rivers" has two meanings.', 'Ask: why'])
    assert.deepEqual(questionsIn(text), [], text);
});
