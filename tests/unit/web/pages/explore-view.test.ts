// What the explorer works out for the measures and months in its address.
import assert from 'node:assert/strict';
import test from 'node:test';
import { readQuery, writeQuery } from '../../../../src/web/lib/query.ts';
import { explorerParameters } from '../../../../src/web/pages/explore/parameters.ts';
import {
  compare,
  monthToCompare,
  findChoices,
  monthToRead,
  newestMonths,
  notesOn,
  rangeOf,
  wholeRange,
  yearsBetween,
} from '../../../../src/web/pages/explore/view.ts';
import { makeShown } from '../../../fixtures/shown.ts';

const rows = (length: number, value = 10) => Array.from({ length }, () => value);
/** Two years from January 2024. */
const long = makeShown({ from: '2024-01', rows: rows(24), shortName: 'Long' });
/** From July 2025 to April 2026, without a figure for December. */
const late = makeShown({
  from: '2025-07',
  rows: [...rows(5), null, ...rows(4)],
  shortName: 'Late',
});
const open = { from: '', to: '' };
const rangeFor = (values = open, measures = [long, late]) => {
  const range = rangeOf(measures, values);
  assert.ok(range);
  return range;
};

// ---------- The months ----------

test('the page begins where all measures have figures, and ends with the newest', () => {
  assert.deepEqual(rangeFor(), {
    ...{ from: '2025-07', to: '2026-04' },
    ...{ first: '2024-01', last: '2026-04', start: '2025-07' },
    usual: { from: '2025-07', to: '2026-04' },
    isTurned: false,
  });
  assert.equal(rangeFor(open, [long]).from, '2024-01');
  assert.equal(rangeOf([], open), undefined);
  assert.equal(rangeOf([makeShown({ from: '2024-01', rows: [null, null] })], open), undefined);
});

test('an open end never lies on the wrong side of the month that was chosen', () => {
  const months = (from: string, to: string) => {
    const range = rangeFor({ from, to });
    return [range.from, range.to, range.isTurned];
  };
  assert.deepEqual(months('2024-05', ''), ['2024-05', '2026-04', false]);
  assert.deepEqual(months('', '2024-05'), ['2024-01', '2024-05', false]);
  assert.deepEqual(months('', '2020-05'), ['2020-05', '2020-05', false]);
  assert.deepEqual(months('2027-01', ''), ['2027-01', '2027-01', false]);
  assert.deepEqual(months('2025-12', '2025-03'), ['2025-03', '2025-12', true]);
});

test('beside a month that was chosen, the page knows what an open end would mean', () => {
  const usual = (from: string, to: string) => rangeFor({ from, to }).usual;
  assert.deepEqual(usual('2024-05', '2026-01'), { from: '2025-07', to: '2026-04' });
  assert.deepEqual(usual('2024-05', '2024-08'), { from: '2024-01', to: '2026-04' });
  assert.deepEqual(usual('2027-01', '2020-05'), { from: '2020-05', to: '2027-01' });
});

test('every month is asked for with an open end where the page takes it on its own', () => {
  assert.deepEqual(wholeRange(rangeFor()), { from: '2024-01', to: '' });
  assert.deepEqual(wholeRange(rangeFor(open, [long])), open);
});

test('the month to read is the newest one that all have, unless another one is chosen', () => {
  const range = rangeFor();
  const newest = newestMonths([long, late], range);
  assert.equal(newest.shared, '2025-11');
  assert.deepEqual(
    newest.each.map(({ period }) => period),
    ['2025-12', '2026-04'],
  );
  assert.equal(monthToRead('', range, newest), '2025-11');
  assert.equal(monthToRead('2026-01', range, newest), '2026-01');
  // One that is not shown any more.
  assert.equal(monthToRead('2024-01', range, newest), '2025-11');
  const apart = rangeFor({ from: '2025-12', to: '' });
  assert.equal(newestMonths([long, late], apart).shared, undefined);
  assert.equal(monthToRead('', apart, newestMonths([long, late], apart)), '2026-04');
});

test('the month to compare with can be outside the range, but not before the calendar', () => {
  const range = rangeFor();
  assert.equal(monthToCompare('2025-11', 'yoy', range), '2024-11');
  assert.equal(monthToCompare('2025-07', 'mom', range), '2025-06');
  assert.equal(monthToCompare('2025-11', 'first', range), '2025-07');
  assert.equal(monthToCompare('2025-07', 'first', range), undefined);
  assert.equal(monthToCompare('2000-03', 'yoy', range), undefined);
});

test('the rows, the lines and the two months belong together', () => {
  const values = { month: '', with: 'mom' as const };
  const {
    month,
    against,
    rows: compared,
    lines,
  } = compare([long, late], values, rangeFor(), '2026-06-01');
  assert.deepEqual([month, against], ['2025-11', '2025-10']);
  assert.deepEqual(
    compared.map(({ name, now, before }) => [name, now.value, before?.value]),
    [
      ['Long', 10, 10],
      ['Late', 10, 10],
    ],
  );
  assert.equal(lines.length, 2);
  assert.notEqual(lines[0], lines[1]);
});

// ---------- The notes ----------

test('a note is there once for all months that have it, the newest first', () => {
  const same = 'The publisher changed its form.';
  const measure = makeShown({
    from: '2025-01',
    rows: [
      { value: 1, note: same },
      { value: 2, note: same, revisionNote: 'First published as 3.' },
      4,
      { value: 5, note: 'Not in the range.' },
    ],
    shortName: 'Noted',
  });
  assert.deepEqual(notesOn([measure], ['2025-01', '2025-02', '2025-03']), [
    { measure: 'Noted', periods: ['2025-01', '2025-02'], text: same },
    { measure: 'Noted', periods: ['2025-02'], text: 'First published as 3.' },
  ]);
  // A table on record can say what the notes of some months say.
  const table = { id: 'both', title: 'Both sets' };
  const others = { [measure.id]: { table, report: 'report', years: [], told: ['2025-01'] } };
  assert.deepEqual(notesOn([measure], ['2025-01', '2025-02'], others), [
    { measure: 'Noted', periods: ['2025-02'], text: same },
    { measure: 'Noted', periods: ['2025-02'], text: 'First published as 3.' },
    {
      ...{ measure: 'Noted', periods: ['2025-01'], table },
      text: 'After reconciliation, the report gives other figures.',
    },
  ]);
});

test('a measure is found by every word of its name, its meaning or another name for it', () => {
  const choice = (name: string, words: string) => ({
    ...{ id: name, name, shortName: name, group: 'Fuel supply', words, about: 'A day’s average.' },
    ...{ unit: 'kt/d', first: '2025-01', last: '2025-12', terms: [] },
  });
  const choices = [choice('Cooking gas supply', 'LPG'), choice('Petrol stock', 'PMS days')];
  const found = (words: string) => findChoices(choices, words).map(({ name }) => name);
  assert.equal(found(' ').length, 2);
  assert.deepEqual(found('lpg'), ['Cooking gas supply']);
  assert.deepEqual(found('stocks pet'), ['Petrol stock']);
  assert.deepEqual(found('trol'), []);
  assert.deepEqual(found('gas pms'), []);
});

test('the years are those with one of the months', () => {
  assert.deepEqual(yearsBetween('2024-12', '2026-01'), [2024, 2025, 2026]);
  assert.deepEqual(yearsBetween('2025-03', '2025-03'), [2025]);
});

// ---------- The address ----------

const names = { combined: 'Oil and condensate', crude: 'Crude oil', gas: 'Gas' };
const parameters = explorerParameters(names, { first: '2024-01', last: '2026-04' });
const read = (query: string) => readQuery(new URLSearchParams(query), parameters);

test('an address without a query shows the usual measures and is written without one', () => {
  const { values, notices } = read('');
  assert.deepEqual(values.s, ['combined', 'crude']);
  assert.deepEqual(notices, []);
  assert.deepEqual(writeQuery(values, parameters), {});
});

test('an empty choice of measures has a word of its own', () => {
  const { values, notices } = read('s=none');
  assert.deepEqual([values.s, notices], [[], []]);
  assert.deepEqual(writeQuery(values, parameters), { s: 'none' });
  // An empty field of a form is nothing that anybody chose.
  assert.deepEqual(read('s=').values.s, ['combined', 'crude']);
});

test('measures can be written in one field or in several, as a form sends them', () => {
  assert.deepEqual(read('s=gas,crude').values.s, ['gas', 'crude']);
  assert.deepEqual(read('s=gas&s=crude').values.s, ['gas', 'crude']);
});

test('a month that nothing covers is named, and the end stays open', () => {
  for (const name of ['from', 'to', 'month'])
    for (const month of ['2023-12', '2026-05', '2025-13', 'May']) {
      const { values, notices } = read(`${name}=${month}`);
      assert.equal(values[name as 'from'], '', month);
      assert.deepEqual(
        notices.map((notice) => notice.name),
        [name],
        month,
      );
    }
  assert.equal(read('from=2024-01').values.from, '2024-01');
});
