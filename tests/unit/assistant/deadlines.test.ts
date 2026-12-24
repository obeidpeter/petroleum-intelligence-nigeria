import assert from 'node:assert/strict';
import test from 'node:test';
import { answer } from '../../../src/assistant/index.ts';
import { realContext } from '../../fixtures/assistant.ts';

const { data } = realContext;

/** The first text of each reply, by its question. The day of the question is the second item. */
type Case = readonly [question: string, now: string, first: RegExp | null];

const check = (cases: readonly Case[]) => {
  const faults = cases.flatMap(([question, now, wanted]) => {
    const { kind, blocks } = answer(data, question, { now });
    const [first] = blocks;
    const text = first?.type === 'text' ? first.text : '';
    const isRight = wanted ? kind === 'answer' && wanted.test(text) : kind !== 'answer';
    return isRight ? [] : [`${question} (${now}): [${kind}] ${text}`];
  });
  assert.deepEqual(faults, []);
};

test('a deadline that runs from the end of a licence is worked out from that day', () => {
  check([
    ['My licence ends on 31 May 2027, when must I renew it?', '2027-01-10', /^Due by 1 May 2027/],
    ['My permit runs out on 30 April 2027. By when do I renew?', '2027-01-10', /by 31 March 2027/],
    // The rule has 30 days, so a day in the last month is too late.
    ['My licence expires on 20 March 2027, when should I renew?', '2027-03-01', /has passed/],
    ['When do I renew my licence?', '2027-03-10', /^Due by 1 December 2027/],
  ]);
});

test('a deadline that runs from an accounting period is worked out from that period', () => {
  check([
    [
      'Our financial year starts on 1 October 2027. When is the estimated tax return due?',
      '2027-08-02',
      /^Due by 30 November 2027/,
    ],
    [
      'Our accounting period ended on 31 March 2027. When is the annual royalty return due?',
      '2027-05-02',
      /^Due by 31 August 2027/,
    ],
  ]);
});

test('a monthly or quarterly deadline follows the month or quarter it is for', () => {
  check([
    ['When is the levy for March sales due?', '2027-04-05', /^Due by 21 April 2027, in 16 days/],
    ['When is the 0.5% levy due for sales in July 2027?', '2027-08-05', /^Due by 21 August 2027/],
    ['When is the royalty return for May 2027 due?', '2027-06-01', /^Due by 14 June 2027/],
    [
      'When do I report contracts awarded in the second quarter?',
      '2027-06-20',
      /^Due by 30 July 2027/,
    ],
    ['We made a bulk sale on 3 June 2027. When is the report due?', '2027-06-04', /17 June 2027/],
  ]);
});

test('another day is in time or too late for the deadline that lies nearest', () => {
  check([
    ['Can I pay the levy on 22 June 2027?', '2027-06-01', /^22 June 2027 is too late: .*21 June/],
    ['Can I pay the levy on 20 June 2027?', '2027-06-01', /^20 June 2027 is in time/],
    [
      'If I send the lifting schedule on 15 May 2027, is it late?',
      '2027-05-01',
      /too late: it is due before 15 May 2027, so the last safe day is 14 May 2027/,
    ],
    ['Can I submit a bid on 16 April 2027?', '2027-01-20', /too late: the last day is 15 April/],
    ['Can I submit a bid on 1 February 2027?', '2027-01-20', /^1 February 2027 is too early/],
    [
      'Can I register for the round on 14 January 2027?',
      '2027-01-04',
      /14 January 2027 is in time/,
    ],
  ]);
});

test('what is open, over or in force depends on the day of the question', () => {
  check([
    [
      'Is registration for the round still open?',
      '2027-01-10',
      /^Yes\. .* 15 January 2027, in 5 days/,
    ],
    [
      'Is registration for the round still open?',
      '2027-01-16',
      /^No\. Registration closed on 15 January 2027/,
    ],
    ['Do the round regulations still apply?', '2027-11-30', /7 December 2027, in 7 days/],
    [
      'Do the round regulations still apply?',
      '2027-12-09',
      /7 December 2027\. That day has passed/,
    ],
    ['How many days are left until bids are due?', '2027-04-10', /15 April 2027, in 5 days/],
  ]);
});

test('another question about the same thing gets no day', () => {
  check([
    ['What happens if the levy is late?', '2027-04-05', /^An unpaid levy costs a further 10%/],
    ['What is the penalty if my royalty return is late?', '2027-04-05', /attracts an extra 10%/],
    ['When was the levy introduced?', '2027-04-05', null],
    ['When will registration for the 2028 licensing round close?', '2027-04-05', null],
    [
      'When was the 2026 licensing round announced?',
      '2027-04-05',
      /announced .* on 6 October 2026/,
    ],
  ]);
});

test('a list of dates says which of them the text has and the day has passed', () => {
  const { blocks } = answer(data, 'What is the timetable of the 2026 licensing round?', {
    now: '2027-04-20',
  });
  const passed = blocks.find((block) => block.type === 'text' && block.label === 'What has passed');
  const text = passed?.type === 'text' ? passed.text : '';
  assert.match(text, /15 January 2027/);
  assert.match(text, /15 April 2027/);
  assert.doesNotMatch(text, /7 May 2027/);
});

test('the dates of a month have those that come once in a quarter', () => {
  const events = (question: string) =>
    answer(data, question, { now: '2027-05-20' }).query.entities.join(' ');
  assert.match(events('What is due in July 2027?'), /nigerian-content-procurement-report/);
  assert.match(events('What is due in June 2027?'), /nigerian-content-contract-list/);
  assert.doesNotMatch(events('What is due in August 2027?'), /nigerian-content-(proc|contract)/);
});

test('the end of a licence and the application to renew it are two days', () => {
  check([
    [
      'My NMDPRA licence ends on 30 June 2027. By when must I apply to renew it?',
      '2026-12-24',
      /^Due by 31 May 2027/,
    ],
  ]);
});

test('a yearly report on a year is due in the year after it, whatever its text says', () => {
  check([
    [
      'When is the performance report on 2027 due at NCDMB?',
      '2026-12-24',
      /^Due by 29 February 2028/,
    ],
    [
      'When is the statement of the decommissioning fund for 2027 due?',
      '2026-12-24',
      /^Due by 30 March 2028/,
    ],
    [
      'When is the first data protection audit return of a new company due?',
      '2026-12-24',
      /within 15 months/,
    ],
  ]);
});
