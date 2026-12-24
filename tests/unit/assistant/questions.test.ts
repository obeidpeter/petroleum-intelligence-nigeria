// The questions that a question back offers, and the figures that a question compares with.
import assert from 'node:assert/strict';
import test from 'node:test';
import type { OperationValue, PeriodValue, SeriesView } from '../../../src/assistant/contract.ts';
import { limitFor } from '../../../src/assistant/respond/limits.ts';
import { limitText, orderOf, questionAbout } from '../../../src/assistant/respond/questions.ts';
import { largeContext } from '../../fixtures/assistant.ts';
import { makeView } from '../../fixtures/view.ts';

const crude = { shortName: 'Crude oil' };
const y2025: PeriodValue = { form: 'span', from: '2025-01', to: '2025-12', label: '2025' };
const june: PeriodValue = { form: 'month', month: '2025-06' };
const above: OperationValue = {
  name: 'threshold',
  side: 'above',
  limit: { value: 1.7, unit: 'million barrels a day' },
};

test('an option is the whole question about one figure', () => {
  const ask = (tasks: OperationValue[], more = {}) =>
    questionAbout(crude, { periods: [y2025], tasks, ...more });
  assert.equal(ask([]), 'What was crude oil in 2025?');
  assert.equal(ask([], { by: 'quarter' }), 'Crude oil by quarter in 2025');
  assert.equal(ask([{ name: 'max' }]), 'Which month had the highest crude oil in 2025?');
  assert.equal(
    ask([{ name: 'rank', place: 2, order: 'lowest' }]),
    'Which month had the second lowest crude oil in 2025?',
  );
  assert.equal(
    ask([{ name: 'rank', count: 3, order: 'highest' }]),
    'What are the three highest months for crude oil in 2025?',
  );
  assert.equal(ask([{ name: 'rank' }]), 'Rank the months by crude oil in 2025, highest first');
  assert.equal(ask([{ name: 'mean' }]), 'What is the average crude oil in 2025?');
  assert.equal(
    ask([{ name: 'sum' }], { by: 'year' }),
    'What is the total crude oil by year in 2025?',
  );
  assert.equal(
    ask([{ name: 'max' }, { name: 'min' }]),
    'What is the highest and lowest crude oil in 2025?',
  );
  assert.equal(
    ask([{ name: 'range' }], { without: [june] }),
    'What is the gap between the highest and the lowest month for crude oil in 2025 without June 2025?',
  );
  assert.equal(
    ask([above]),
    'How many months were above 1.7 million barrels a day for crude oil in 2025?',
  );
  // Two calculations that do not fit in one sentence.
  assert.equal(ask([above, { name: 'mean' }]), undefined);
  assert.equal(ask([{ name: 'range' }], { by: 'year' }), undefined);
});

test('an order and a limit in words', () => {
  assert.deepEqual(
    [undefined, { name: 'min' }, { name: 'max' }, { name: 'rank', order: 'lowest' }].map((task) =>
      orderOf(task as OperationValue),
    ),
    ['highest', 'lowest', 'highest', 'lowest'],
  );
  const text = (side: 'above' | 'below', orEqual: boolean) =>
    limitText({ name: 'threshold', side, ...(orEqual ? { orEqual } : {}) }, '5 kb/d');
  assert.deepEqual(
    [text('above', false), text('above', true), text('below', false), text('below', true)],
    ['above 5 kb/d', 'at least 5 kb/d', 'below 5 kb/d', 'at most 5 kb/d'],
  );
});

test('a limit is put into the unit of the figures, and the reply says how it was read', () => {
  const oil = makeView('rate', 'kb/d', '2025-01', [1600, 1700]);
  const gas = makeView('volume', 'MMSCF', '2025-01', [217_000, 224_000]);
  const rigs = makeView('count', 'rigs', '2025-01', [40, 43]);
  const price = makeView('price', 'US$/barrel', '2025-01', [75, 80]);
  const read = (view: SeriesView, value: number, unit?: string) => {
    const found = limitFor(view, { value, ...(unit ? { unit } : {}) }, view.months);
    return found && [found.value, found.text, found.note];
  };
  assert.deepEqual(read(oil, 1.7, 'million barrels a day'), [
    1700,
    '1,700 kb/d',
    '1.7 million barrels a day is 1,700 kb/d.',
  ]);
  // The same number in the same unit needs no note.
  assert.deepEqual(read(oil, 1700, 'thousand barrels a day'), [1700, '1,700 kb/d', '']);
  assert.deepEqual(read(oil, 1.7, 'million barrels'), [
    1700,
    '1,700 kb/d',
    'The figures are for a day, so 1.7 million barrels was read as 1.7 million barrels a day.',
  ]);
  assert.deepEqual(read(gas, 218, 'Bscf'), [
    218_000,
    '218,000 MMSCF',
    '218 Bscf is 218,000 MMSCF.',
  ]);
  assert.deepEqual(read(price, 78, 'US$'), [78, 'US$78 a barrel', '']);
  // Without a unit, only a figure that these figures can reach.
  assert.deepEqual(read(oil, 1650), [1650, '1,650 kb/d', '']);
  assert.deepEqual(read(rigs, 41), [41, '41 rigs', '']);
  assert.equal(read(oil, 5), undefined);
  assert.equal(read(oil, 5, '₦'), undefined);
  assert.equal(read(oil, 5, 'tonnes'), undefined);

  // A monthly amount and a limit for a day.
  const daily = limitFor(gas, { value: 7.5, unit: 'Bscf/d' }, gas.months);
  assert.deepEqual(
    [daily?.value, daily?.view.measure.unit, daily?.view.points.get('2025-01')?.value],
    [7.5, 'Bscf/d', 7],
  );
  assert.match(daily?.note ?? '', /divided by its days/);

  const average = limitFor(rigs, 'average', rigs.months);
  assert.deepEqual([average?.value, average?.text], [41.5, 'their average of 41.5 rigs']);
  assert.equal(limitFor(rigs, undefined, rigs.months), undefined);
  assert.equal(limitFor(rigs, 'average', ['2024-01']), undefined);
  // 1.7 is million barrels a day, the unit of the headline figure.
  const headline = limitFor(
    largeContext.measures.get('combined') as SeriesView,
    { value: 1.7 },
    [],
  );
  assert.deepEqual(
    [headline?.value, headline?.note],
    [1700, '1.7 was read as 1.7 million barrels a day.'],
  );
});
