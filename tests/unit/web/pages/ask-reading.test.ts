// The fields below an answer: what a question was read as, and what another choice asks.
import assert from 'node:assert/strict';
import test from 'node:test';
import type { AskResponse } from '../../../../src/assistant/contract.ts';
import { addMonths, formatPeriod } from '../../../../src/shared/periods.ts';
import {
  changeReading,
  fieldsOf,
  questionOf,
  readingIn,
  readingOf,
  type Choice,
  type Reading,
} from '../../../../src/web/pages/ask/reading.ts';

const choice = (id: string, from: string, to: string): Choice => ({
  id,
  name: `Name of ${id}`,
  inText: `name of ${id}`,
  group: id === 'c' ? 'Gas' : 'Oil',
  from,
  to,
});
const choices = [
  choice('a', '2024-01', '2026-06'),
  choice('b', '2025-03', '2025-09'),
  choice('c', '2024-01', '2024-12'),
];
const query = (
  operation: AskResponse['query']['operation'],
  periods: string[],
  measures = ['a'],
  intent: AskResponse['query']['intent'] = 'series',
) => ({ intent, operation, periods, measures });
const read = (...args: Parameters<typeof query>) => readingOf(query(...args), [], choices);

test('one month, two months and a span are read as fields', () => {
  assert.deepEqual(read('latest', ['2026-06']), { measure: 'a', month: '2026-06', against: '' });
  for (const [before, against] of [
    ['2025-06', 'year'],
    ['2026-05', 'month'],
    ['2024-02', '2024-02'],
  ] as const)
    assert.deepEqual(read('compare', ['2026-06', before]), {
      measure: 'a',
      month: '2026-06',
      against,
    });
  assert.deepEqual(read('mean', ['2025-01', '2025-02', '2025-03']), {
    measure: 'a',
    show: 'mean',
    from: '2025-01',
    to: '2025-03',
  });
});

test('months without a figure belong to what was asked', () => {
  assert.deepEqual(readingOf(query('mean', ['2026-05', '2026-06']), ['2026-07'], choices), {
    measure: 'a',
    show: 'mean',
    from: '2026-05',
    to: '2026-07',
  });
});

test('a question that does not fit into the fields has none', () => {
  assert.equal(readingOf(undefined, [], choices), undefined);
  assert.equal(read('latest', ['2026-06'], ['a', 'b']), undefined);
  assert.equal(read('latest', ['2026-06'], ['unknown']), undefined);
  assert.equal(read('latest', ['2026-06'], ['a'], 'glossary'), undefined);
  assert.equal(read('share', ['2026-06']), undefined);
  assert.equal(read('mean', []), undefined);
  assert.equal(read('mean', ['2025-01', '2025-03']), undefined);
});

test('a comparison follows the month that it is made with', () => {
  const reading: Reading = { measure: 'a', month: '2026-06', against: 'year' };
  const next = changeReading(reading, 'month', '2025-02', choices);
  assert.match(questionOf(next, choices), /name of a .*February 2024 to February 2025/);
  // A month is not compared with itself.
  const other = changeReading({ ...reading, against: '2025-02' }, 'month', '2025-02', choices);
  assert.deepEqual(other, { measure: 'a', month: '2025-02', against: '' });
});

test('another measure keeps the months as far as it has them', () => {
  const span: Reading = { measure: 'a', show: 'max', from: '2024-01', to: '2026-06' };
  assert.deepEqual(changeReading(span, 'measure', 'b', choices), {
    measure: 'b',
    show: 'max',
    from: '2025-03',
    to: '2025-09',
  });
  const month: Reading = { measure: 'a', month: '2026-06', against: '2026-01' };
  assert.deepEqual(changeReading(month, 'measure', 'c', choices), {
    measure: 'c',
    month: '2024-12',
    against: '',
  });
  assert.equal(changeReading(month, 'measure', 'unknown', choices), month);
});

test('a span never ends before it begins', () => {
  const span: Reading = { measure: 'a', show: 'mean', from: '2025-01', to: '2025-06' };
  const after = changeReading(span, 'from', '2025-09', choices);
  assert.deepEqual(after, { ...span, from: '2025-09', to: '2025-09' });
  assert.equal(
    questionOf(after, choices),
    questionOf({ measure: 'a', month: '2025-09', against: '' }, choices),
  );
  assert.deepEqual(changeReading(span, 'to', '2024-05', choices), {
    ...span,
    from: '2024-05',
    to: '2024-05',
  });
});

test('the fields hold the reading, and the form that they send gives it back', () => {
  for (const reading of [
    { measure: 'a', month: '2026-06', against: '' },
    { measure: 'a', month: '2026-06', against: 'year' },
    { measure: 'b', month: '2025-09', against: '2025-04' },
    { measure: 'c', show: 'min', from: '2024-02', to: '2024-08' },
    { measure: 'a', show: 'sum', from: '2024-02', to: '2024-08' },
    // A month that is not published yet stays in its field.
    { measure: 'a', month: addMonths('2026-06', 2), against: '' },
  ] satisfies Reading[]) {
    const fields = fieldsOf(reading, choices);
    for (const { label, value, options } of fields) {
      const values = options.flatMap((option) =>
        'group' in option ? option.options.map((each) => each.value) : [option.value],
      );
      assert.ok(values.includes(value), `${label} offers ${value}`);
      assert.equal(new Set(values).size, values.length, label);
    }
    const form = new URLSearchParams(fields.map(({ name, value }) => [name, value]));
    assert.deepEqual(readingIn(form, choices), reading);
  }
});

test('a form with other values is not read', () => {
  for (const form of [
    '',
    'q=oil',
    'measure=unknown&month=2025-01',
    'measure=a',
    'measure=a&month=2025-13',
    'measure=a&show=nonsense&from=2025-01&to=2025-02',
    'measure=a&show=constructor&from=2025-01&to=2025-02',
    'measure=a&show=mean&from=2025-01',
  ])
    assert.equal(readingIn(new URLSearchParams(form), choices), undefined, form);
  // Somebody without a script can choose the months the wrong way round.
  assert.deepEqual(
    readingIn(new URLSearchParams('measure=a&show=mean&from=2025-05&to=2025-01'), choices),
    { measure: 'a', show: 'mean', from: '2025-01', to: '2025-05' },
  );
  assert.deepEqual(readingIn(new URLSearchParams('measure=a&month=2025-05&against=x'), choices), {
    measure: 'a',
    month: '2025-05',
    against: '',
  });
});

test('the newest month stands first', () => {
  const month = fieldsOf({ measure: 'b', month: '2025-05', against: '' }, choices).find(
    ({ name }) => name === 'month',
  );
  const [first] = month?.options ?? [];
  assert.ok(first && 'label' in first);
  assert.equal(first.label, formatPeriod('2025-09'));
});
