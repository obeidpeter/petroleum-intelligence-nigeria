// Asks the list in tests/fixtures/ratios.ts. The figures come from arithmetic of its own.
import assert from 'node:assert/strict';
import test from 'node:test';
import type { AskResponse } from '../../../../src/assistant/contract.ts';
import figure from '../../../../src/assistant/intents/figure/index.ts';
import several from '../../../../src/assistant/intents/several/index.ts';
import share from '../../../../src/assistant/intents/share/index.ts';
import { trace } from '../../../../src/assistant/pipeline.ts';
import {
  ratioContext,
  ratioFacts,
  ratioQuestions,
  type RatioQuestion,
} from '../../../fixtures/ratios.ts';
import { commonMonth, publishedMonths, workOut } from '../../../fixtures/worked.ts';

test('there are thirty questions of each kind, and every figure can be worked out', () => {
  const kinds = new Set(ratioQuestions.map(({ about }) => about));
  assert.equal(kinds.size, 6);
  for (const kind of kinds)
    assert.ok(ratioQuestions.filter(({ about }) => about === kind).length >= 30, kind);
  assert.equal(new Set(ratioQuestions.map(({ question }) => question)).size, ratioQuestions.length);
  for (const item of ratioQuestions) {
    for (const figure of item.figures) assert.ok(Number.isFinite(worked(item, figure)), figure);
    for (const id of item.measures)
      assert.ok(publishedMonths(ratioFacts, id, '2000..2100').length, id);
  }
});

const latestOf = ({ measures, months }: RatioQuestion): string =>
  months === 'common' ? commonMonth(ratioFacts, measures) : 'latest';
const worked = (item: RatioQuestion, figure: string): number =>
  workOut(figure.replace(/^\*/, ''), ratioFacts, latestOf(item));

const numbersIn = (text: string): number[] =>
  (text.match(/-?\d[\d,]*(?:\.\d+)?/g) ?? []).map((number) => Number(number.replaceAll(',', '')));

/** Everything that a visitor can read. */
const textOf = (response: AskResponse): string => JSON.stringify(response);

/** The figures of a reply, those in its sentences included. */
const figuresIn = ({ title, blocks }: AskResponse): number[] => [
  ...numbersIn(title),
  ...blocks.flatMap((block): number[] => {
    if (block.type === 'stat') return [block.value];
    if (block.type === 'calc') return [block.value ?? [], numbersIn(block.text)].flat();
    if (block.type === 'text') return numbersIn(block.text);
    if (block.type === 'table') return block.rows.flat().filter((cell) => typeof cell === 'number');
    return [];
  }),
];

/** A difference may be shown without its sign, and a figure with four digits. */
const isShown = (expected: number, among: readonly number[]) =>
  among.some(
    (value) =>
      Math.abs(Math.abs(value) - Math.abs(expected)) <=
      Math.max(0.0051, Math.abs(expected) * 0.0006),
  );

const list = (items: readonly string[]) => [...new Set(items)].sort().join(', ');

/** What is wrong with the reply to one question. */
export function problemsOf(item: RatioQuestion): string[] {
  if (item.operation.startsWith('gap ')) {
    const operation = item.operation.slice(4);
    if (!problemsOf({ ...item, operation }).length) return ['answered now, so it is no gap'];
    return problemsOf({ ...item, operation: 'no' });
  }
  const { question, operation, measures, months = '', figures, words } = item;
  const { response } = trace(question, ratioContext, { intents: { figure, several, share } });
  const { kind, query, title } = response;
  if (operation === 'no') return kind === 'answer' ? [`an answer: ${title}`] : [];
  const expected = { refuse: 'not_covered', ask: 'clarify' }[operation] ?? 'answer';
  if (kind !== expected) return [`${kind}: ${title}`];

  const problems: string[] = [];
  const need = (isRight: boolean, problem: string) => isRight || problems.push(problem);
  if (kind === 'answer') {
    need(query.operation === operation, `the operation is ${query.operation}`);
    need(list(query.measures) === list(measures), `the measures are ${list(query.measures)}`);
    const wanted = months.split(', ').flatMap((part) =>
      measures.flatMap((id) => {
        if (part === 'common') return [latestOf(item)];
        // One month that was named is in the reply, whether it is published or not.
        return /^\d{4}-\d\d$/.test(part) ? [part] : publishedMonths(ratioFacts, id, part);
      }),
    );
    need(list(query.periods) === list(wanted), `the months are ${list(query.periods)}`);
  }
  const shown = figuresIn(response);
  for (const figure of figures) {
    const value = worked(item, figure);
    need(isShown(value, shown), `no ${figure}, which is ${value}`);
    if (figure.startsWith('*'))
      need(isShown(value, numbersIn(title)), `no ${figure}, which is ${value}, in "${title}"`);
  }
  for (const word of words)
    need(textOf(response).toLowerCase().includes(word.toLowerCase()), `no "${word}"`);
  return problems;
}

for (const about of new Set(ratioQuestions.map((item) => item.about)))
  test(`${about}: every question gets its answer`, () => {
    const wrong = ratioQuestions
      .filter((item) => item.about === about)
      .flatMap((item) => {
        const problems = problemsOf(item);
        return problems.length ? [`${item.question}\n    ${problems.join('\n    ')}`] : [];
      });
    assert.equal(wrong.join('\n'), '');
  });
