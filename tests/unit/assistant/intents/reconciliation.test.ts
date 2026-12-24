import assert from 'node:assert/strict';
import test from 'node:test';
import type { Context } from '../../../../src/assistant/contract.ts';
import reconciliationIntent from '../../../../src/assistant/intents/reconciliation/index.ts';
import {
  also,
  explained,
  saidIn,
} from '../../../../src/assistant/intents/reconciliation/passages.ts';
import { trace } from '../../../../src/assistant/pipeline.ts';
import { formatNumber } from '../../../../src/shared/format.ts';
import { realContext } from '../../../fixtures/assistant.ts';
import { reconciliation, textOf, wrongReplies } from '../../../fixtures/limits.ts';

const intents = { reconciliation: reconciliationIntent };
const ask = (question: string, context: Context = realContext) =>
  trace(question, context, { intents }).response;

/** "2025" for its twelve months, and "" for a reply that is about no time. */
function timeOf(periods: readonly string[]): string {
  const [first = '', last = ''] = [periods[0], periods.at(-1)];
  if (periods.length < 2) return first;
  return periods.length === 12 && first.slice(0, 4) === last.slice(0, 4)
    ? first.slice(0, 4)
    : `${first}..${last}`;
}

test('questions about the figures themselves', () => {
  assert.deepEqual(
    wrongReplies(reconciliation, intents, realContext, ({ query }) =>
      [query.measures[0] ?? '-', timeOf(query.periods)].filter(Boolean).join(' '),
    ),
    [],
  );
});

test('every paragraph and every sentence that a reply takes from the guide is there once', () => {
  for (const item of [...explained, ...Object.values(also)]) {
    const paragraphs =
      realContext.data.guide.find(({ id }) => id === item.section)?.paragraphs ?? [];
    const found = paragraphs.filter(({ text }) => text.includes(item.has));
    assert.equal(found.length, 1, `${item.section}: ${item.has}`);
    for (const id of item.measures) assert.ok(realContext.measures.has(id), id);
  }
  for (const item of explained)
    if (item.name) assert.ok(saidIn(item, realContext).length > 20, item.name);
});

test('an amount is right, rounded or wrong by the published figure', () => {
  const view = realContext.measures.get('combined');
  const month = '2026-06';
  const { value = 0 } = view?.points.get(month) ?? {};
  const verdict = (amount: string) =>
    /^(Yes, rounded|Yes|No)\./.exec(ask(`Was oil production ${amount} in June 2026?`).title)?.[1];
  assert.equal(verdict(`${formatNumber(value, 2)} kb/d`), 'Yes');
  assert.equal(verdict(`${formatNumber(value * 1000, 0)} barrels a day`), 'Yes');
  assert.equal(verdict(`${(value / 1000).toFixed(2)} million barrels a day`), 'Yes, rounded');
  assert.equal(verdict(`${formatNumber(value * 1000, 0)} million barrels a day`), 'No');
  assert.equal(verdict(`${((value + 60) / 1000).toFixed(2)} million barrels a day`), 'No');
  // Rounded to a whole number it would be right, but nobody would call that the same.
  assert.equal(verdict('2 million barrels a day'), 'No');
});

test('two figures of one month are both named with their publication', () => {
  const table = realContext.data.tables.find(({ id }) => id === 'oil-2025-reconciled');
  const at = (id: string) => table?.columns.findIndex((column) => column.id === id) ?? -1;
  const row = table?.rows.find((cells) => cells[at('month')] === 'March 2025') ?? [];
  const [monthly, reconciled] = ['total-monthly', 'total-reconciled'].map((id) =>
    formatNumber(Number(row[at(id)]), 2),
  );
  assert.ok(monthly !== reconciled);
  const { title } = ask('Do the oil figures for March 2025 match the annual report?');
  assert.ok(title.includes(`${monthly} kb/d in the monthly table`), title);
  assert.ok(title.includes(`${reconciled} kb/d in the annual report`), title);
});

test('a comparison that the site does not have is refused without the figure it does have', () => {
  for (const [question, id, month] of [
    ['What does the annual report say about oil production in June 2026?', 'combined', '2026-06'],
    ['How much gas was flared in June 2021 as seen by satellite?', 'gas-flared', '2021-06'],
  ] as const) {
    const response = ask(question);
    const view = realContext.measures.get(id);
    const own = formatNumber(view?.points.get(month)?.value ?? 0, view?.measure.digits ?? 0);
    assert.equal(response.kind, 'not_covered', question);
    assert.ok(!textOf(response).includes(own), question);
  }
});

test('there are enough questions, and none twice', () => {
  const questions = reconciliation.map(({ question }) => question.toLowerCase());
  assert.ok(questions.length >= 90);
  assert.equal(new Set(questions).size, questions.length);
});

test('no differing figure on record is not the same as a right figure', () => {
  assert.match(
    textOf(ask('Is there a misprint in the November 2026 oil figure?')),
    /That does not prove that the figure is right/,
  );
});

test('a year without a figure has no status', () => {
  const { title } = ask('Was crude delivered to refineries revised in 2025?');
  assert.doesNotMatch(title, /revised/);
});
