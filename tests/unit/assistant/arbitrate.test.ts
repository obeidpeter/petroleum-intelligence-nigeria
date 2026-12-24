import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import type {
  Block,
  Draft,
  IntentModule,
  Score,
  SeriesView,
  SpanType,
} from '../../../src/assistant/contract.ts';
import { mean, point } from '../../../src/assistant/engine/index.ts';
import { arbitrate, rankIntents } from '../../../src/assistant/intents/arbitrate.ts';
import intents from '../../../src/assistant/intents/index.gen.ts';
import { readAndTag } from '../../../src/assistant/pipeline.ts';
import { largeContext } from '../../fixtures/assistant.ts';

const draft = (title: string, changes: Partial<Draft> = {}): Draft => ({
  kind: 'answer',
  title,
  reading: 'A reading.',
  query: { intent: 'none', operation: 'none', measures: [], periods: [], entities: [] },
  ...changes,
});

interface Made {
  score: number | null;
  priority?: number;
  loose?: true;
  words?: number[];
  /** The types of span that it uses. */
  types?: SpanType[];
  draft?: Partial<Draft> | null;
}

/** An intent that uses the measure and the period of a question. */
const intent = (name: string, made: Made): IntentModule => ({
  priority: made.priority ?? 0,
  score: ({ spans }): Score | null =>
    made.score === null
      ? null
      : {
          score: made.score,
          reason: name,
          uses: spans.filter((span) => (made.types ?? ['measure', 'period']).includes(span.type)),
          ...(made.loose ? { loose: made.loose } : {}),
          ...(made.words ? { words: made.words } : {}),
        },
  run: () => (made.draft === null ? null : draft(name, made.draft)),
});

function decide(text: string, all: Record<string, Made>) {
  const question = readAndTag(text, largeContext);
  const modules = Object.fromEntries(
    Object.entries(all).map(([name, made]) => [name, intent(name, made)]),
  );
  const ranked = rankIntents(modules, question, largeContext);
  const { draft: found, stopped, notUsed } = arbitrate(ranked, question, largeContext);
  return {
    order: ranked.map((candidate) => candidate.name),
    winner: found?.title,
    stopped: stopped?.candidate.name,
    notUsed,
  };
}

const june = point(largeContext.measures.get('crude') as SeriesView, '2026-06');
const table = (kind: 'text' | 'number'): Block => ({
  type: 'table',
  label: 'Fees',
  columns: [{ label: 'Fee', kind }],
  rows: [],
});
const plain = 'crude oil in June';
const narrowed = 'crude oil by Shell in June';

test('the highest score wins, then the priority, then the name', () => {
  assert.deepEqual(
    decide(plain, {
      a: { score: 0.5, priority: 9 },
      b: { score: 0.9, priority: 1 },
      c: { score: 0.9, priority: 2 },
      d: { score: 0.9, priority: 1 },
      e: { score: null },
      f: { score: 0.1 },
    }).order,
    ['c', 'b', 'd', 'a'],
  );
});

test('an intent that cannot reply after all passes the question on', () => {
  const { winner } = decide(plain, { a: { score: 0.9, draft: null }, b: { score: 0.3 } });
  assert.equal(winner, 'b');
});

test('no score can carry a question with a word that nobody understood', () => {
  const result = decide(narrowed, { a: { score: 1 }, b: { score: 0.9 } });
  assert.deepEqual([result.winner, result.stopped], [undefined, 'a']);
  // Neither can a question back, which would hide it as well.
  const clarify = decide(narrowed, { a: { score: 1, draft: { kind: 'clarify' } } });
  assert.equal(clarify.winner, undefined);
});

test('a refusal has to understand the whole question when it gives figures', () => {
  const refuse = (changes: Partial<Draft>) =>
    decide(narrowed, { a: { score: 1, draft: { kind: 'not_covered', ...changes } } }).winner;
  // "The site has no figures by company" gives nothing away, whatever else was asked.
  assert.equal(refuse({}), 'a');
  // "Crude oil has no figure for June" would pass over the company.
  const query = { ...draft('').query, measures: ['crude'], periods: ['2026-06'] };
  assert.equal(refuse({ query, results: [june] }), undefined);
  assert.equal(refuse({ blocks: [table('number')] }), undefined);
  assert.equal(refuse({ blocks: [table('text')] }), 'a');
});

test('an intent keeps the promise of Score.uses', () => {
  const query = { ...draft('').query, measures: ['crude'], periods: ['2026-06'] };
  const stat = (value: number): Block => ({
    type: 'stat',
    label: 'Crude oil',
    value,
    unit: 'kb/d',
    period: '2026-06',
  });
  const run =
    (changes: Partial<Draft>, text = 'crude oil in June 2026') =>
    () =>
      decide(text, { a: { score: 1, draft: { query, results: [june], ...changes } } });
  const value = june.value as number;
  assert.equal(run({ blocks: [stat(value)] })().winner, 'a');

  assert.throws(run({}, 'gas production in June 2026'), /uses "gas production", which is not/);
  assert.throws(run({}, 'crude oil in May 2026'), /uses "May 2026" and leaves that month out/);
  assert.throws(run({ results: [] }), /its reply is about 2026-06, and no calculation is/);
  assert.throws(run({ blocks: [stat(value + 1)] }), /"Crude oil" comes from no calculation/);
  assert.throws(run({}, 'crude oil early 2026'), /claims "early 2026", a time that was not read/);
  assert.throws(run({}, 'crude oil in 2026'), /uses "2026" and leaves out 2026-01, 2026-02/);
  // Words that a negation covers are used in order to leave them out.
  const negated = run({}, 'crude oil in June 2026, not in May 2026');
  assert.throws(negated, /uses "May 2026"/);
  assert.equal(
    decide('crude oil in June 2026, not in May 2026', {
      a: { score: 1, types: ['measure', 'period', 'polarity'], draft: { query, results: [june] } },
    }).winner,
    'a',
  );
  // "Early 2026 without June" is not about June, and has to be about the other months.
  const crude = largeContext.measures.get('crude') as SeriesView;
  const without = (months: string[]) =>
    decide('crude oil from May to July 2026 without June', {
      a: {
        score: 1,
        types: ['measure', 'period', 'polarity'],
        draft: { query: { ...query, periods: months }, results: [mean(crude, months)] },
      },
    }).winner;
  assert.equal(without(['2026-05', '2026-07']), 'a');
  assert.throws(() => without(['2026-05']), /leaves out 2026-07/);
});

test('a change needs the two ends of a time, and nothing else the months between', () => {
  const crude = largeContext.measures.get('crude') as SeriesView;
  const run = (operation: Draft['query']['operation'], text: string, months: string[]) => () =>
    decide(text, {
      a: {
        score: 1,
        draft: {
          query: { ...draft('').query, operation, measures: ['crude'], periods: months },
          results: months.map((month) => point(crude, month)),
        },
      },
    }).winner;
  const text = 'crude oil from June to August 2026';
  const ends = ['2026-06', '2026-08'];
  assert.equal(run('difference', text, ends)(), 'a');
  assert.equal(run('compare', text, ends)(), 'a');
  assert.throws(run('mean', text, ends), /leaves out 2026-07 of crude/);
  assert.throws(run('difference', text, ['2026-06']), /leaves out 2026-08 of crude/);
  // Between two quarters, both of them count in full.
  const quarters = 'crude oil from Q1 to Q3 2026';
  assert.throws(run('difference', quarters, ['2026-01', '2026-09']), /leaves out 2026-02, 2026-03/);
  // Two times are compared in every month, not only in the first and the last of each.
  const two = ['2026-04', '2026-06', '2026-07', '2026-09'];
  assert.throws(run('compare', 'crude oil in Q2 2026 vs Q3 2026', two), /leaves out 2026-05/);
  assert.throws(run('difference', 'crude oil in Q2 2026 vs Q3 2026', two), /leaves out 2026-05/);
  // Up to the latest month, also when that is not said.
  const latest = crude.latest as string;
  assert.equal(run('difference', 'crude oil since June 2026', ['2026-06', latest])(), 'a');
});

test('a score is a number from 0 to 1', () => {
  assert.throws(() => decide(plain, { a: { score: 1.2 } }), /1\.2 is not from 0 to 1/);
  assert.throws(() => decide(plain, { a: { score: Number.NaN } }), /not from 0 to 1/);
});

test('after a stopped intent, an answer has to understand every word', () => {
  const words = narrowed.split(' ').map((_, index) => index);
  const decideWith = (second: Partial<Made>) =>
    decide(narrowed, { a: { score: 0.9 }, b: { score: 0.3, ...second } });
  const stopped = decideWith({});
  assert.deepEqual([stopped.winner, stopped.stopped], [undefined, 'a']);
  assert.equal(decideWith({ words }).winner, 'b');
  assert.equal(decideWith({ words, draft: { kind: 'clarify' } }).winner, 'b');
});

test('after a stopped intent, a refusal has to fit about as well', () => {
  const second = (score: number) =>
    decide(narrowed, { a: { score: 0.9 }, b: { score, draft: { kind: 'not_covered' } } }).winner;
  assert.equal(second(0.7), 'b');
  assert.equal(second(0.5), undefined);
});

test('a loose reply comes first or not at all', () => {
  const alone = decide(narrowed, { b: { score: 0.7, loose: true } });
  assert.deepEqual([alone.winner, alone.notUsed], ['b', ['by Shell']]);
  // Here the first intent was stopped by "by Shell", so the second may not pass over it.
  const second = decide(narrowed, { a: { score: 0.9 }, b: { score: 0.7, loose: true } });
  assert.deepEqual([second.winner, second.stopped], [undefined, 'a']);
});

test('a loose reply is accounted for word by word as soon as it has figures', () => {
  const run = (changes: Partial<Draft>) =>
    decide(narrowed, { a: { score: 1, loose: true, draft: changes } }).winner;
  assert.equal(run({}), 'a');
  assert.equal(run({ blocks: [table('text')] }), 'a');
  assert.equal(run({ blocks: [table('number')] }), undefined);
  const query = { ...draft('').query, measures: ['crude'], periods: ['2026-06'] };
  assert.equal(run({ query, results: [june] }), undefined);
});

test('an answer never rests on a guess', () => {
  const answerFor = (...ids: string[]): Pick<Made, 'draft'> => ({
    draft: {
      query: { ...draft('').query, measures: ids, periods: ['2026-06'] },
      results: ids.map((id) => point(largeContext.measures.get(id) as SeriesView, '2026-06')),
    },
  });
  const text = 'rigs in June';
  const ids = readAndTag(text, largeContext).spans.flatMap((span) =>
    span.type === 'measure' ? span.value.ids : [],
  );
  assert.ok(ids.length > 1);
  // Choosing one of the measures that the word could mean is a guess. Showing all of them is not.
  const one = decide(text, { a: { score: 0.9, ...answerFor('rigs-active') }, b: { score: 0.3 } });
  assert.equal(one.winner, 'b');
  assert.equal(decide(text, { a: { score: 0.9, ...answerFor(...ids) } }).winner, 'a');
  // Nothing but weak spans.
  assert.equal(decide('rigs', { a: { score: 0.9 } }).winner, undefined);
  assert.equal(decide('rigs', { a: { score: 0.9, draft: { kind: 'clarify' } } }).winner, 'a');
});

test('every intent has the priority that docs/assistant.md gives it, and no two are equal', () => {
  const docs = readFileSync(new URL('../../../docs/assistant.md', import.meta.url), 'utf8');
  const planned = new Map(
    [...docs.matchAll(/^\|.*`intents\/([a-z-]+)\/`.*\| (\d+) +\|$/gm)].map(([, name, number]) => [
      name,
      Number(number),
    ]),
  );
  assert.ok(planned.size > 10);
  assert.equal(new Set(planned.values()).size, planned.size);
  for (const [name, { priority }] of Object.entries(intents as Record<string, IntentModule>))
    assert.equal(priority, planned.get(name), `the priority of intents/${name}/`);
});
