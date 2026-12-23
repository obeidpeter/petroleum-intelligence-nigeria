import assert from 'node:assert/strict';
import test from 'node:test';
import type { Draft, IntentModule, Score } from '../../../src/assistant/contract.ts';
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
          uses: spans.filter((span) => ['measure', 'period'].includes(span.type)),
          ...(made.loose ? { loose: made.loose } : {}),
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
  // A reply that gives nothing away may.
  const refusal = decide(narrowed, { a: { score: 1, draft: { kind: 'not_covered' } } });
  assert.equal(refusal.winner, 'a');
});

test('after a stopped intent, only one that fits about as well may answer', () => {
  const loose = { loose: true } as const;
  const far = decide(narrowed, { a: { score: 0.9 }, b: { score: 0.5, ...loose } });
  assert.deepEqual([far.winner, far.stopped], [undefined, 'a']);
  const near = decide(narrowed, { a: { score: 0.9 }, b: { score: 0.7, ...loose } });
  assert.deepEqual([near.winner, near.notUsed], ['b', ['by Shell']]);
});

test('a loose answer cannot have measures', () => {
  const query = { ...draft('').query, measures: ['crude'] };
  assert.throws(
    () => decide(plain, { a: { score: 1, loose: true, draft: { query } } }),
    /cannot be loose/,
  );
});

test('an answer never rests on a guess', () => {
  const query = (...measures: string[]) => ({ draft: { query: { ...draft('').query, measures } } });
  const text = 'rigs in June';
  const ids = readAndTag(text, largeContext).spans.flatMap((span) =>
    span.type === 'measure' ? span.value.ids : [],
  );
  assert.ok(ids.length > 1);
  // Choosing one of the measures that the word could mean is a guess. Showing all of them is not.
  const one = decide(text, { a: { score: 0.9, ...query('rigs-active') }, b: { score: 0.3 } });
  assert.equal(one.winner, 'b');
  assert.equal(decide(text, { a: { score: 0.9, ...query(...ids) } }).winner, 'a');
  // Nothing but weak spans.
  assert.equal(decide('rigs', { a: { score: 0.9 } }).winner, undefined);
  assert.equal(decide('rigs', { a: { score: 0.9, draft: { kind: 'clarify' } } }).winner, 'a');
});

test('no two intents have the same priority', () => {
  const priorities = Object.values(intents as Record<string, IntentModule>).map(
    (item) => item.priority,
  );
  assert.equal(new Set(priorities).size, priorities.length);
});
