import assert from 'node:assert/strict';
import test from 'node:test';
import { courseOf, describeCourse, describeNote, summarise } from '../../../src/shared/summary.ts';
import { makeShown } from '../../fixtures/shown.ts';

const today = '2026-04-20';
const none = { value: null, status: 'not_yet_published' } as const;
const rigs = { unit: 'rigs', quantity: 'count', digits: 0 } as const;

/** January 2025 to April 2026. The series comes ten days after the end of a month. */
const measure = makeShown({
  ...rigs,
  from: '2025-01',
  rows: [20, 22, 24, 40, 30, 30, null, 30, 30, 30, 30, 30, 18, 25, 27, none],
});

test('a summary has the newest figure, its changes and the extremes', () => {
  const { newest, monthBefore, yearBefore, lowest, highest, freshness } = summarise(measure, today);
  assert.equal(newest?.period, '2026-03');
  // 27 against 25 in February, and against 24 in March 2025.
  assert.deepEqual(monthBefore, { from: '2026-02', by: 2, percent: 8 });
  assert.deepEqual(yearBefore, { from: '2025-03', by: 3, percent: 12.5 });
  assert.deepEqual(lowest, { value: 18, periods: ['2026-01'] });
  assert.deepEqual(highest, { value: 40, periods: ['2025-04'] });
  assert.deepEqual(freshness, {
    state: 'up-to-date',
    next: { period: '2026-04', on: '2026-05-10' },
  });
});

test('it has the average of each year and the months without a figure', () => {
  const { years, absences } = summarise(measure, today);
  assert.deepEqual(
    // (18 + 25 + 27) ÷ 3, and 316 ÷ 11 for the year with a gap.
    years.map(({ year, value, isWhole }) => [year, value.toFixed(4), isWhole]),
    [
      [2026, '23.3333', false],
      [2025, '28.7273', false],
    ],
  );
  assert.deepEqual(absences, [
    { reason: 'left-out', periods: ['2025-07'] },
    { reason: 'running', periods: ['2026-04'] },
  ]);
});

test('a range narrows everything except the month to compare with', () => {
  const summary = summarise(measure, today, { from: '2026-02', to: '2026-02' });
  assert.equal(summary.newest?.period, '2026-02');
  assert.deepEqual(summary.monthBefore, { from: '2026-01', by: 7, percent: 38.8888888889 });
  assert.deepEqual(summary.yearBefore?.from, '2025-02');
  assert.deepEqual(summary.lowest, summary.highest);
  assert.equal(summary.years.length, 1);
  assert.deepEqual(summary.absences, []);
  assert.equal(summary.freshness?.next.period, '2026-04');
});

test('the course alone has the same figures and gives the same sentences', () => {
  for (const range of [
    {},
    { from: '2025-07', to: '2026-02' },
    { from: '2025-07', to: '2025-07' },
  ]) {
    const [course, summary] = [courseOf(measure, range), summarise(measure, today, range)];
    for (const [name, value] of Object.entries(course))
      assert.deepEqual(summary[name as keyof typeof course], value);
    assert.equal(describeCourse(course), describeCourse(summary));
  }
  assert.equal(courseOf(measure, { from: '2025-07', to: '2025-07' }).newest, undefined);
});

test('a month that the publisher left out has come out all the same', () => {
  const late = makeShown({ ...rigs, from: '2026-01', rows: [1, 2, null] });
  const { newest, freshness } = summarise(late, today);
  assert.equal(newest?.period, '2026-02');
  assert.equal(freshness?.next.period, '2026-04');
});

test('nothing is made up when no month has a figure', () => {
  const empty = summarise(makeShown({ ...rigs, from: '2026-01', rows: [null, none] }), today);
  assert.equal(empty.newest, undefined);
  assert.equal(empty.monthBefore, undefined);
  assert.equal(empty.lowest, undefined);
  assert.equal(empty.freshness, undefined);
  assert.deepEqual(empty.years, []);
  assert.equal(describeCourse(empty), 'No month has a figure.');
  assert.deepEqual(summarise(measure, today, { from: '2027-01' }).months, []);
});

test('notes are given once for all months that have the same one', () => {
  const measure = makeShown({
    ...rigs,
    from: '2026-01',
    rows: [
      { value: 1, note: 'Counted by hand.' },
      { value: 2, note: 'Counted by hand.' },
      { value: 3, status: 'revised', revisionNote: 'It was 4.' },
    ],
  });
  assert.deepEqual(summarise(measure, today).notes.map(describeNote), [
    'January and February 2026: Counted by hand.',
    'March 2026: It was 4.',
  ]);
  assert.equal(summarise(measure, today, { from: '2026-03' }).notes.length, 1);
});

const course = (rows: Parameters<typeof makeShown>[0]['rows'], range = {}, from = '2025-01') =>
  describeCourse(summarise(makeShown({ ...rigs, from, rows }), today, range));

test('the course names the newest run, the lowest month and the highest one', () => {
  // January 2026 was below the year before, February and March were above it.
  assert.equal(
    describeCourse(summarise(measure, today)),
    'February and March 2026 were above the same months a year earlier. The lowest month was January 2026, with 18 rigs, and the highest was April 2025, with 40 rigs.',
  );
  const year = [5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5];
  assert.match(
    course([...year, 5, 4, 3, 2]),
    /^Every month from February to April 2026 was below the same month a year earlier\. /,
  );
  assert.match(course([...year, 6]), /^January 2026 was above the same month a year earlier\. /);
  // Nothing to say when it is the same, or when there is no year before it.
  assert.match(course([...year, 6, 5]), /^The lowest figure was 5 rigs, in 13 months, and the /);
  assert.match(course([1, 2]), /^The lowest month was /);
  assert.match(course([1, 2], {}, '2000-01'), /^The lowest month was January 2000/);
});

test('a run of months that all have a note leads to the notes', () => {
  const note = 'The annual report gives 6.';
  const year = [5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5];
  assert.match(
    course([...year, 5, { value: 4, note }, { value: 3, note }, { value: 2, note }]),
    /^Every month from February to April 2026 was below the same month a year earlier\. See the notes on these months\. /,
  );
  assert.match(
    course([...year, { value: 6, note }]),
    /^January 2026 was above the same month a year earlier\. See the note on this month\. /,
  );
  assert.doesNotMatch(course([...year, 5, 4, { value: 3, note }]), /See the note/);
});

test('the run stays within the range', () => {
  const rows = [...Array<number>(12).fill(5), 6, 7, 8, 9];
  assert.match(
    course(rows, { from: '2026-03' }),
    /^March and April 2026 were above the same months a year earlier\. /,
  );
});

test('months with the same figure are named together, and many are counted', () => {
  assert.equal(
    course([1, 3, 3, 2]),
    'The lowest month was January 2025, with 1 rig, and the highest were February and March 2025, with 3 rigs.',
  );
  assert.equal(
    course([1, 1, 3, 3, 3, 3]),
    'The lowest months were January and February 2025, with 1 rig, and the highest figure was 3 rigs, in 4 months.',
  );
  assert.equal(course([2, 2]), 'Every month has the same figure, 2 rigs.');
  assert.equal(course([null, 2]), 'Only February 2025 has a figure, 2 rigs.');
});
