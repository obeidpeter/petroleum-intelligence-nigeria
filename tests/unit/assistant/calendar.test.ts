// The calendar on the days of the visitor: the day a licence was issued, the month or the year a
// return is for, what is late, what is due in a time, and how far the licensing round has come.
import test from 'node:test';
import { checkReplies } from '../../fixtures/whole.ts';

test('a day of issue decides when a licence ends', () => {
  checkReplies(
    `
    Our depot licence was issued on 9 February 2027. When does it run out? => answer: 31 December 2027 | renew by 1 December 2027
    We were granted a station licence on 9 February 2027. By when do we apply for the renewal? => answer: renew by 1 December 2027
    My service permit from NMDPRA was issued on 1 April 2027. When is it over? => answer: 1 April 2028 | renew by 2 March 2028
    Our upstream company was formed on 15 January 2027. When are the first accounts due? => answer: 15 July 2028
  `,
    '2027-04-02',
  );
});

test('a return is judged for the month or the year that it is for', () => {
  checkReplies(
    `
    I filed the royalty return for February on 16 March 2027. Was it late? => answer: Yes, late. | 14 March 2027 | ~two days late
    I filed the royalty return for February on 12 March 2027. Was it late? => answer: No, not late. | 14 March 2027
    monthly royalty return for February, is it late now => answer: Yes, late. | 14 March 2027
    levy for March 2027, when is it due => answer: 21 April 2027
    annual royalty return for 2026 deadline => answer: 31 May 2027
    when i go submit annual royalty return for 2026 => answer: 31 May 2027
    when was the 2025 annual royalty return due => answer: 31 May 2026
    when must i submit the NMDPRA annual flaring report for 2026 => answer: 31 March 2027
  `,
    '2027-03-20',
  );
});

test('the day that has just passed is not hidden behind that of the next year', () => {
  checkReplies(
    `
    Is the annual report to NMDPRA late? => answer: Yes, late. | 31 March 2027, 2 days ago
    When was the NMDPRA annual report last due? => answer: last due by 31 March 2027
    When was the levy last due? => answer: last due by 21 March 2027
  `,
    '2027-04-02',
  );
});

test('what is due in a time is all that the calendar has in it', () => {
  checkReplies(
    `
    What is due tomorrow? => answer: Nothing in the calendar for 15 June 2027
    What must I file next month? => answer: July 2027 | ~21 July 2027
    Which deadlines fall in the next 10 days? => answer: 14 June 2027 to 24 June 2027 | ~21 June 2027 | !~14 July 2027
    What was due last month? => answer: May 2027 | ~31 May 2027
    which deadlines are between 1 July and 31 August 2027 => answer: 1 July 2027 to 31 August 2027
    What does a depot have to file before the end of the year? => answer: 31 December 2027 | midstream and downstream
    Which returns must an oil producer send this month? => answer: June 2027 | upstream | ~Monthly royalty return
  `,
    '2027-06-14',
  );
});

test('the licensing round is where its timetable says on that day', () => {
  checkReplies(
    `
    how far is the licensing round => answer: registration closes, 15 January 2027
    how long do I still have to join the round => answer: 15 January 2027, in 22 days
    Has the licensing round been cancelled? => answer: no news of that
    When is the next bid round after 2026? => not_covered: No round after the one of 2026
  `,
    '2026-12-24',
  );
  checkReplies(
    `
    Can a new company still register for the bid round? => answer: No. | 15 January 2027
    is the licensing round still going on => answer: Yes. | technical bids
  `,
    '2027-04-20',
  );
  checkReplies(
    `
    Is the 2026 round finished? => answer: Yes, by its timetable | 7 May 2027
    who won the blocks in the 2026 round => answer: not on this site
  `,
    '2027-05-10',
  );
});
