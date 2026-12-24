import assert from 'node:assert/strict';
import test from 'node:test';
import { hasDate, nextDates } from '../../../src/shared/calendar.ts';

const days = (...args: Parameters<typeof nextDates>) => nextDates(...args).map(({ date }) => date);

test('a monthly event comes on its day of each month', () => {
  const levy = { monthly: { day: 21 }, deadline: 'by' } as const;
  assert.deepEqual(days(levy, '2026-12-21', 3), ['2026-12-21', '2027-01-21', '2027-02-21']);
  assert.deepEqual(days(levy, '2026-12-22', 2), ['2027-01-21', '2027-02-21']);
});

test('a rule that counts the days of each year moves by a day in a leap year', () => {
  const report = {
    yearly: '03-31',
    deadline: 'by',
    rule: 'Within 90 days of the end of each calendar year',
  } as const;
  assert.deepEqual(days(report, '2027-01-01', 3), ['2027-03-31', '2028-03-30', '2029-03-31']);
  assert.deepEqual(days(report, '2027-04-01'), ['2028-03-30']);
  const estimate = {
    deadline: 'by',
    rule: 'Within 60 days of the beginning of each year',
  } as const;
  assert.deepEqual(days(estimate, '2027-03-01', 2), ['2027-03-01', '2028-02-29']);
  assert.deepEqual(days(estimate, '2027-03-02'), ['2028-02-29']);
});

test('a shorter month has the event on its last day', () => {
  const report = { monthly: { day: 31 }, deadline: 'by' } as const;
  assert.deepEqual(days(report, '2027-01-31', 4), [
    '2027-01-31',
    '2027-02-28',
    '2027-03-31',
    '2027-04-30',
  ]);
  assert.deepEqual(days({ monthly: { day: 30 }, deadline: 'by' }, '2028-02-01'), ['2028-02-29']);
});

test('a yearly event comes on its day of each year', () => {
  const filing = { yearly: '03-31', deadline: 'by' } as const;
  assert.deepEqual(days(filing, '2026-12-23', 2), ['2027-03-31', '2028-03-31']);
  assert.deepEqual(days(filing, '2027-03-31'), ['2027-03-31']);
  assert.deepEqual(days({ yearly: '02-29', deadline: 'by' }, '2027-01-01', 2), [
    '2027-02-28',
    '2028-02-29',
  ]);
});

test('a rule that counts the days of a year is a day earlier in a leap year', () => {
  const statement = { yearly: { day: 90 }, deadline: 'by' } as const;
  assert.deepEqual(days(statement, '2026-12-23', 3), ['2027-03-31', '2028-03-30', '2029-03-31']);
  assert.deepEqual(days(statement, '2028-03-31'), ['2029-03-31']);
  assert.deepEqual(days({ yearly: { day: 60 }, deadline: 'by' }, '2027-01-01', 2), [
    '2027-03-01',
    '2028-02-29',
  ]);
  assert.deepEqual(nextDates({ yearly: { day: 1 }, deadline: 'before' }, '2026-12-31'), [
    { date: '2027-01-01', lastSafeDay: '2026-12-31' },
  ]);
});

test('a quarterly event comes on its day of each quarter', () => {
  const report = { quarterly: { day: 30 }, deadline: 'by' } as const;
  const expected = ['2027-01-30', '2027-04-30', '2027-07-30', '2027-10-30', '2028-01-30'];
  assert.deepEqual(days(report, '2026-12-23', 5), expected);
  assert.deepEqual(days(report, '2027-01-30', 5), expected);
  // It is over for this quarter, whatever month of the quarter it is.
  for (const from of ['2027-01-31', '2027-02-01', '2027-03-31', '2027-04-01'])
    assert.deepEqual(days(report, from), ['2027-04-30'], from);
});

test('a negative day of a quarter counts back from the start of the next one', () => {
  const list = { quarterly: { day: -30 }, deadline: 'by' } as const;
  const expected = ['2027-03-02', '2027-06-01', '2027-09-01', '2027-12-02', '2028-03-02'];
  assert.deepEqual(days(list, '2026-12-23', 5), expected);
  assert.deepEqual(days(list, '2026-12-02'), ['2026-12-02']);
  assert.deepEqual(days({ quarterly: { day: -1 }, deadline: 'by' }, '2027-02-01', 2), [
    '2027-03-31',
    '2027-06-30',
  ]);
  assert.deepEqual(nextDates({ quarterly: { day: 1 }, deadline: 'before' }, '2027-03-31'), [
    { date: '2027-04-01', lastSafeDay: '2027-03-31' },
  ]);
});

test('"before" ends on the day before', () => {
  const notice = { yearly: '03-01', deadline: 'before' } as const;
  assert.deepEqual(nextDates(notice, '2028-02-29'), [
    { date: '2028-03-01', lastSafeDay: '2028-02-29' },
  ]);
  // On the day itself it is too late.
  assert.deepEqual(nextDates(notice, '2028-03-01'), [
    { date: '2029-03-01', lastSafeDay: '2029-02-28' },
  ]);
  assert.deepEqual(nextDates({ yearly: '01-01', deadline: 'before' }, '2026-12-31'), [
    { date: '2027-01-01', lastSafeDay: '2026-12-31' },
  ]);
  assert.deepEqual(nextDates({ monthly: { day: 15 }, deadline: 'before' }, '2027-01-02'), [
    { date: '2027-01-15', lastSafeDay: '2027-01-14' },
  ]);
});

test('an event of several days counts until its last day', () => {
  const window = { date: '2027-02-02', endDate: '2027-04-15', deadline: 'by' } as const;
  const dates = [{ date: '2027-02-02', endDate: '2027-04-15', lastSafeDay: '2027-04-15' }];
  assert.deepEqual(nextDates(window, '2026-12-23', 5), dates);
  assert.deepEqual(nextDates(window, '2027-04-15'), dates);
  assert.deepEqual(nextDates(window, '2027-04-16'), []);
});

test('an event with only a rule has no dates', () => {
  assert.deepEqual(nextDates({ deadline: 'by' }, '2026-12-23', 3), []);
  assert.equal(hasDate({ deadline: 'by' }), false);
  assert.equal(hasDate({ deadline: 'by', quarterly: { day: 30 } }), true);
});
