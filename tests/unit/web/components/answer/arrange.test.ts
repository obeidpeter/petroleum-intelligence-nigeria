// Which part of an answer stands where, and what is not said twice.
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  arrange,
  countItems,
  countRows,
  isInTitle,
  isSaid,
} from '../../../../../src/web/components/answer/arrange.ts';
import { tellAnswer } from '../../../../../src/web/components/answer/citation.ts';
import { readAnswer } from '../../../../../src/web/components/answer/read.ts';

const read = (json: object) => readAnswer({ title: 'Title', ...json }) ?? assert.fail();
const stat = (label: string, value: number, unit = 'kb/d', digits = 2) => ({
  type: 'stat' as const,
  label,
  value,
  unit,
  digits,
  status: 'provisional',
});
const text = (label: string, words: string) => ({ type: 'text' as const, label, text: words });
const labels = (blocks: { label: string }[]) => blocks.map(({ label }) => label);

test('a figure in the title is found as a whole number, also as a price', () => {
  assert.ok(isInTitle('Oil, May 2025: 1,716.74 kb/d', stat('Oil', 1716.74)));
  assert.ok(isInTitle('Price: US$27.90 a barrel', stat('Price', 27.9, 'US$/barrel')));
  assert.ok(!isInTitle('131 rigs', stat('Rigs', 31, 'rigs', 0)));
  assert.ok(!isInTitle('Oil: 11.72 kb/d', stat('Oil', 1.72)));
  assert.ok(!isInTitle('Oil rose', stat('Oil', 5)));
});

test('one figure in the title is not repeated, and of two figures each keeps its status', () => {
  const one = read({ title: 'Oil: 5.00 kb/d', blocks: [stat('Oil', 5), text('Method', 'Added.')] });
  assert.equal(arrange(one).figure?.value, 5);
  assert.deepEqual([labels(arrange(one).near), labels(arrange(one).far)], [[], ['Method']]);
  assert.equal(tellAnswer(one), 'Oil: 5.00 kb/d, provisional.');

  const two = { title: 'Oil 5.00 kb/d; no figure for gas', blocks: [stat('Oil', 5)] };
  const query = { intent: 'series', operation: 'latest', measures: ['oil', 'gas'], periods: [] };
  const { figure, near } = arrange(read({ ...two, query }));
  assert.deepEqual([figure, labels(near)], [undefined, ['Oil']]);
});

test('a sentence is left out only when the title says all of it', () => {
  assert.ok(isSaid('Active rigs fell in May 2025', 'Active rigs fell in May 2025.'));
  assert.ok(isSaid('May 2025 was 5.00 kb/d (2.00%) higher', '5.00 kb/d (2.00%) higher'));
  assert.ok(!isSaid('Active rigs fell in May 2025', 'Active rigs fell from 9 to 5.'));
  assert.ok(!isSaid('Oil: 11.72', 'Oil: 1.72'));

  const { lead } = arrange(
    read({
      title: 'This site holds no prices',
      kind: 'not_covered',
      blocks: [text('Why', 'This site holds no prices. The publisher does not allow it. Ask it.')],
    }),
  );
  assert.deepEqual(
    [lead?.label, lead?.first, lead?.rest],
    ['Why', 'The publisher does not allow it.', 'Ask it.'],
  );
});

test('when the title names a term or a date, the first sentence is the answer', () => {
  const query = { intent: 'content', operation: 'describe', measures: [], periods: [] };
  const blocks = [text('Monthly return', 'Due by 5 May 2025. By the 5th of each month.')];
  const links = [
    { label: 'See the calendar event "Monthly return"', href: '/calendar' },
    { label: 'See the glossary term "Barrel"', href: '/glossary/barrel' },
  ];
  const answer = read({ title: 'Monthly return', query, blocks, links });
  const { lead } = arrange(answer);
  assert.deepEqual([lead?.isAnswer, lead?.label], [true, '']);
  assert.equal(tellAnswer(answer), 'Monthly return. Due by 5 May 2025.');
  // A long sentence is read and not seen at a glance.
  const long = read({
    title: 'Barrel',
    query,
    blocks: [text('Definition', 'word '.repeat(40))],
    links,
  });
  assert.equal(arrange(long).lead?.isAnswer, false);
  // The title is the answer already, so it stays the largest text.
  const said = read({ title: 'The barrel is no longer used', query, blocks, links });
  assert.equal(arrange(said).lead?.isAnswer, false);
});

test('what is short stands near the answer, and texts and long tables after the sources', () => {
  const table = (rows: number) => ({
    type: 'table',
    label: 'By month',
    columns: [
      { label: 'Month', kind: 'month' },
      { label: 'Oil', kind: 'number' },
    ],
    rows: Array.from({ length: rows }, () => ['2025-01', 1]),
  });
  const total = { type: 'calc', label: 'Total', text: 'The figures add up to 9.' };
  const split = (blocks: object[]) => {
    const { near, far } = arrange(read({ blocks }));
    return [labels(near), labels(far)];
  };
  const notes = [text('Notes', 'A.'), { ...total, label: 'Later' }];
  assert.deepEqual(split([total, table(3), ...notes]), [
    ['Total', 'By month'],
    ['Notes', 'Later'],
  ]);
  assert.deepEqual(split([total, table(12), ...notes]), [
    ['Total'],
    ['By month', 'Notes', 'Later'],
  ]);
  // A table at the start is the answer. Only its first rows stand there.
  assert.deepEqual(split([table(40), ...notes]), [['By month'], ['Notes', 'Later']]);
  assert.ok(countRows(40, 2, true) < countRows(40, 2, false));
  assert.equal(countRows(5, 3, true), 5);
});

test('a list that is cut leaves out more than one item', () => {
  assert.equal(countItems(Array.from({ length: 9 }, () => 'short')), 9);
  assert.equal(countItems(Array.from({ length: 20 }, () => 'short')), 8);
  assert.equal(countItems(Array.from({ length: 20 }, () => 'long '.repeat(60))), 3);
});
