// The words, blocks and tables of src/assistant/respond/changes.ts.
import assert from 'node:assert/strict';
import test from 'node:test';
import type { Block } from '../../../src/assistant/contract.ts';
import { compare, mean, point, stepsOf, trend } from '../../../src/assistant/engine/index.ts';
import {
  changeBlocks,
  countText,
  dailyChange,
  differenceText,
  extremes,
  judged,
  lengthNote,
  movement,
  overTime,
  percentBlock,
  stepsTable,
  timesTable,
  totalBlock,
} from '../../../src/assistant/respond/changes.ts';
import { fromTo, monthBeside } from '../../../src/assistant/respond/words.ts';
import { periodRange } from '../../../src/shared/periods.ts';
import { makeView } from '../../fixtures/view.ts';

const oil = makeView('rate', 'kb/d', '2025-11', [100, 150, 150, null, 120]);
const gas = makeView('volume', 'MMSCF', '2026-01', [3100, 2800, 3100]);
const share = makeView('share', '%', '2026-01', [10, 12]);
const between = (view: typeof oil, from: string, to: string) =>
  compare(point(view, from), point(view, to));

/** "Label: text" of every block that has one, and the labels of the others. */
const words = (blocks: readonly Block[]) =>
  blocks.map((block) => ('text' in block ? `${block.label}: ${block.text}` : block.label));

test('a month beside another one of its year goes without the year', () => {
  assert.equal(monthBeside('2026-06', '2026-07'), 'June');
  assert.equal(monthBeside('2025-06', '2026-06'), 'June 2025');
  assert.equal(fromTo('2026-06', '2026-07'), 'June to July 2026');
  assert.equal(fromTo('2025-06', '2026-06'), 'June 2025 to June 2026');
});

test('a difference is said of one of the two', () => {
  const rise = between(oil, '2025-11', '2025-12');
  assert.equal(differenceText(rise), '50 kb/d (50.00%) higher');
  assert.equal(differenceText(rise, true), '50.00% (50 kb/d) higher');
  assert.equal(differenceText(between(oil, '2025-12', '2025-11')), '50 kb/d (33.33%) lower');
  assert.equal(differenceText(between(oil, '2025-12', '2026-01')), 'the same');
  assert.equal(differenceText(trend(share, share.months)), '2 percentage points higher');
});

test('the direction in a question is confirmed or corrected', () => {
  const rise = between(oil, '2025-11', '2025-12');
  const same = between(oil, '2025-12', '2026-01');
  const say = (change: typeof rise, claim: 'up' | 'down' | undefined, isYesNo: boolean) =>
    judged('words', change, { claim, isYesNo });
  assert.equal(say(rise, 'up', true), 'yes, words');
  assert.equal(say(rise, 'down', true), 'no, words');
  assert.equal(say(same, 'up', true), 'no, words');
  assert.equal(say(rise, 'up', false), 'words');
  assert.equal(say(rise, 'down', false), 'words, not down');
  assert.equal(say(rise, undefined, true), 'words');
  assert.equal(
    judged('words', rise, { claim: 'down', isYesNo: false }, ['higher', 'lower']),
    'words, not lower',
  );
});

test('a change in percent is a figure of its own, except for a percentage', () => {
  const rise = between(oil, '2025-11', '2025-12');
  assert.deepEqual(percentBlock(rise, 'November', 'December'), [
    {
      type: 'calc',
      label: 'In percent',
      text: 'December was 50.00% higher than November.',
      value: 50,
      unit: '%',
      digits: 2,
    },
  ]);
  const points = trend(share, share.months);
  assert.deepEqual(percentBlock(points, 'January', 'February'), []);
  assert.deepEqual(words(changeBlocks('Change', '2025-11', '2025-12', rise, true)), [
    'In percent: December 2025 was 50.00% higher than November 2025.',
    'Change: November to December 2025: up 50 kb/d (50.00%).',
  ]);
  const [only, ...others] = changeBlocks('Change', '2026-01', '2026-02', points, true);
  assert.deepEqual(others, []);
  // "2%" would be read as a share, or as a change in percent.
  assert.equal(only?.type === 'calc' && only.unit, 'percentage points');
});

test('a volume of months of different length is also compared by day', () => {
  const [january, february, march] = gas.months.map((month) => [month]);
  const [block, ...others] = dailyChange(gas, january ?? [], february ?? []);
  assert.deepEqual(others, []);
  assert.equal(
    block?.type === 'calc' && block.text,
    'January 2026 has 31 days and February 2026 has 28. Divided by the days, it went from 100.00 MMSCF/d to 100.00 MMSCF/d: unchanged.',
  );
  assert.deepEqual(dailyChange(gas, january ?? [], march ?? []), []);
  assert.deepEqual(dailyChange(oil, ['2025-11'], ['2025-12']), []);
  // For three or more months, words are enough.
  assert.equal(lengthNote(gas, gas.months).length, 1);
  assert.deepEqual(lengthNote(gas, gas.months.slice(1)), []);
  assert.deepEqual(lengthNote(oil, oil.months), []);
});

test('a table of times has a column only for what its rows have', () => {
  const headings = (block: Block) =>
    block.type === 'table' ? block.columns.map(({ label, unit }) => [label, unit]) : [];
  const plain = timesTable('By year', oil, [{ name: '2025', value: 125 }]);
  assert.deepEqual(headings(plain), [
    ['Time', undefined],
    ['test', 'kb/d'],
  ]);
  const list = stepsOf(oil, periodRange('2025-11', '2026-03'));
  const changes = stepsTable('Changes', oil, list);
  assert.deepEqual(headings(changes).slice(2), [
    ['Change', 'kb/d'],
    ['In percent', '%'],
  ]);
  assert.deepEqual(changes.type === 'table' && changes.rows, [
    ['2025-12', 150, 50, 50],
    ['2026-01', 150, 0, 0],
  ]);
  assert.deepEqual(headings(stepsTable('Changes', share, stepsOf(share, share.months))).slice(2), [
    ['Change', 'percentage points'],
  ]);
  const partly = timesTable('By year', oil, [
    { name: '2025', value: 125, part: 'November and December 2025' },
    { name: '2026', value: 135 },
  ]);
  assert.deepEqual(partly.type === 'table' && partly.rows, [
    ['2025', 125, 'November and December 2025'],
    ['2026', 135, 'All'],
  ]);
});

test('many months are shown by year, and each month only once', () => {
  const rowsOf = (block: Block) => (block.type === 'table' ? block.rows : []);
  assert.deepEqual(rowsOf(overTime(oil, ['2026-03', '2026-02', '2026-03', '2026-04'])), [
    ['2026-02', null],
    ['2026-03', 120],
  ]);
  const long = makeView(
    'count',
    'rigs',
    '2024-01',
    Array.from({ length: 26 }, (_, index) => index),
  );
  assert.deepEqual(rowsOf(overTime(long, long.months)), [
    ['2024', mean(long, periodRange('2024-01', '2024-12')).value, 'All'],
    ['2025', mean(long, periodRange('2025-01', '2025-12')).value, 'All'],
    ['2026', 24.5, 'January and February 2026'],
  ]);
});

test('the movement over several months is told in figures', () => {
  assert.equal(countText(9, 6, 1), 'up 6 times and down once, and unchanged twice');
  assert.equal(countText(3, 3, 0), 'up 3 times and down 0 times');
  assert.deepEqual(words(extremes(oil, oil.months)), [
    'Highest: December 2025 and January 2026: 150 kb/d.',
    'Lowest: November 2025: 100 kb/d.',
  ]);
  assert.deepEqual(words(movement(gas, gas.months)).slice(2), [
    'Ups and downs: From one published month to the next it went up once and down once. The latest step, February to March 2026: up 300 MMSCF (10.71%).',
    'By month',
    'Length of the months: These are volumes of whole months. At the same pace, a month of 31 days has more than one of 28 or 30.',
  ]);
  // Two months are their own highest and lowest.
  assert.deepEqual(words(movement(share, share.months)), ['By month']);
});

test('a total comes with its months, or with the reason why there is none', () => {
  assert.deepEqual(words([totalBlock(gas, gas.months)]), [
    'Total: January to March 2026: 9,000 MMSCF.',
  ]);
  const [refused = ''] = words([totalBlock(share, share.months)]);
  assert.match(refused, /^Total: /);
  assert.doesNotMatch(refused, /\d%/);
});
