// The first and the last time that a figure did something: passed a limit, rose, fell, or stood
// above another one. What is expected is worked out here from data/, without the assistant.
import assert from 'node:assert/strict';
import test from 'node:test';
import { trace } from '../../../src/assistant/pipeline.ts';
import { formatPeriod } from '../../../src/shared/periods.ts';
import { realContext } from '../../fixtures/assistant.ts';
import { checkReplies } from '../../fixtures/whole.ts';

type Month = [period: string, value: number];

const figuresOf = (id: string): Month[] =>
  (realContext.data.series.find((series) => series.id === id)?.observations ?? []).flatMap(
    ({ period, value }): Month[] => (value === null ? [] : [[period, value]]),
  );
const titleOf = (question: string) => {
  const { kind, title } = trace(question, realContext).response;
  assert.equal(kind, 'answer', `${question}: ${title}`);
  return title;
};
const checkMonth = (question: string, found: Month | undefined) => {
  assert.ok(found, question);
  const title = titleOf(question);
  assert.ok(title.includes(` in ${formatPeriod(found[0])}: `), `${title}, not ${found[0]}`);
};

test('the first and the last month beyond a limit', () => {
  const domestic = figuresOf('domestic');
  checkMonth(
    'When did domestic gas sales first go over 70,000 MMSCF in one month?',
    domestic.find(([, value]) => value > 70_000),
  );
  checkMonth(
    'when did oil production last go above 1.7 million barrels a day',
    figuresOf('combined').findLast(([, value]) => value > 1700),
  );
  checkMonth(
    'When was petrol stock last above 30 days?',
    figuresOf('petrol-stock-days').findLast(([, value]) => value > 30),
  );
});

test('the last month that rose or fell, over all years or in one', () => {
  const oil = figuresOf('combined');
  const falls = oil.filter(([, value], at) => value < (oil[at - 1]?.[1] ?? 0));
  checkMonth('When did oil production last fall from one month to the next?', falls.at(-1));
  checkMonth(
    'When did oil production last fall in 2025?',
    falls.findLast(([month]) => month.startsWith('2025')),
  );
  const months = titleOf('In which months did oil production fall in 2026?');
  for (const [month] of falls.filter(([month]) => month.startsWith('2026')))
    assert.ok(months.includes(formatPeriod(month).split(' ')[0] as string), months);
});

test('the last month in which one figure stood above another', () => {
  const abroad = new Map(figuresOf('gas-exports'));
  const last = figuresOf('domestic').findLast(
    ([month, value]) => value > (abroad.get(month) ?? value),
  );
  for (const question of [
    'When was the last time domestic gas sales were higher than gas exports?',
    'When was the last time Nigerian buyers took more gas than foreign ones?',
  ])
    checkMonth(question, last);
});

test('when no month fits, the reply says so, and an older series is named', () => {
  checkReplies(`
    when did crude last hit 1.6 million barrels a day => answer: No month
    When did oil production last reach 2 million barrels a day => answer: No month
    When did Nigeria last pump less than a million barrels of crude a day? => answer: Central Bank | ~NUPRC
  `);
});

test('what is no question about a month of a figure is left to others', () => {
  checkReplies(`
    When did the Dangote refinery first produce petrol? => answer|not_covered: !kb/d | !litres a day in
    When was oil first found in Nigeria? => not_covered
    When did the last licensing round close? => answer|not_covered: !kb/d
    When will oil production next rise? => not_covered: !kb/d in
  `);
});
