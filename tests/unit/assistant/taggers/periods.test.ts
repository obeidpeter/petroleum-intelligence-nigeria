import assert from 'node:assert/strict';
import test from 'node:test';
import { largeContext, tagged } from '../../../fixtures/assistant.ts';

const periods = (text: string) => tagged(text, 'period').map((span) => span.value);
const month = (text: string) => ({ form: 'month', month: text });

test('a month is read by name, by short form and by number', () => {
  const cases: Record<string, unknown[]> = {
    'oil in June 2026': [month('2026-06')],
    'oil sept 2025': [month('2025-09')],
    'oil in JAN': [month('2026-01')],
    // December has begun, so it is this one.
    'oil in December': [month('2026-12')],
    'oil 2026-04': [month('2026-04')],
    'oil 4/2026': [month('2026-04')],
    'oil 04/2026 and 05/2026': [month('2026-04'), month('2026-05')],
    'the latest figure': [{ form: 'latest' }],
    'the most recent figure': [{ form: 'latest' }],
    'what is it now': [{ form: 'latest' }],
    'oil production': [],
    'lowest oil on record': [{ form: 'all' }],
  };
  for (const [text, expected] of Object.entries(cases))
    assert.deepEqual(periods(text), expected, text);
});

test('without a year, a month is the last one that has begun', () => {
  const january = { ...largeContext, now: '2026-01-15' };
  const read = (text: string) => tagged(text, 'period', january).map((span) => span.value);
  assert.deepEqual(read('oil in January'), [month('2026-01')]);
  assert.deepEqual(read('oil in March'), [month('2025-03')]);
});

test('"may" is a month only where a date stands', () => {
  const may = [month('2026-05')];
  assert.deepEqual(periods('oil in may'), may);
  assert.deepEqual(periods('May oil production'), may);
  for (const text of ['may I see oil', 'what may it be', 'it may have been', 'you may ask'])
    assert.deepEqual(periods(text), [], text);
});

test('everything else that looks like time is marked as unread', () => {
  const texts = [
    ...['in 2025', 'last year', 'yesterday', 'in Q3', 'since then', 'this week', 'forecast'],
    ...['5/6/2026', '13/2026', 'in 1998', 'June 1998', 'first half', 'monthly', 'tommorow'],
  ];
  for (const text of texts)
    assert.ok(
      periods(`oil ${text}`).some((value) => value.form === 'unread'),
      text,
    );
  // These words speak of time only next to a date or a measure.
  for (const text of ['early 2026', 'last month', 'first gas', 'oil in the second half of 2026'])
    assert.ok(
      periods(text).some((value) => value.form === 'unread'),
      text,
    );
  for (const text of [
    'How do I start a business?',
    'how do I find my first customer',
    'months of working capital',
    'what happens before a permit',
  ])
    assert.deepEqual(periods(text), [], text);
  for (const text of ['oil per day', 'oil a day', 'daily oil', '300 barrels'])
    assert.deepEqual(periods(text), [], text);
});
