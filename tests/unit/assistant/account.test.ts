import assert from 'node:assert/strict';
import test from 'node:test';
import { account } from '../../../src/assistant/account/index.ts';
import type { Span } from '../../../src/assistant/contract.ts';
import { readAndTag } from '../../../src/assistant/pipeline.ts';
import { largeContext } from '../../fixtures/assistant.ts';

interface Options {
  /** The types of span that the intent uses. */
  uses?: Span['type'][];
  words?: number[];
  loose?: true;
}

/** What is left when an intent uses the spans of these types. */
function left(text: string, { uses = ['measure', 'period'], ...rest }: Options = {}) {
  const question = readAndTag(text, largeContext);
  const used = question.spans.filter(
    (span) => uses.includes(span.type) && !(span.type === 'period' && span.value.form === 'unread'),
  );
  const { blocking, notUsed } = account(question, { uses: used, ...rest }, largeContext);
  return {
    blocking: blocking.map((item) => `${item.surface}: ${item.obstacle}`),
    notUsed: [...notUsed],
  };
}
const nothing = { blocking: [], notUsed: [] };

test('ordinary words around a figure do not matter', () => {
  for (const text of [
    'What was crude oil production in June 2026?',
    'Please tell me the crude oil production figure for June 2026, thanks',
    'abeg how much crude oil we produce for June',
    'Draft a brief on crude oil production in June 2026',
    'I need the crude oil number for June. Thank you!',
  ])
    assert.deepEqual(left(text), nothing, text);
});

test('a word that narrows the question stops the answer', () => {
  const cases: Record<string, string[]> = {
    'crude oil production by Shell in June': ['by Shell: unknown'],
    "Shell's crude oil production in June": ["Shell's: unknown"],
    'crude oil production in June for the northern part': ['northern part: unknown'],
    'crude oil production in June, onshore': ['onshore: unknown'],
    'Seplat crude oil production June': ['Seplat: unknown'],
    'crude oil production near Lagos in June': ['near Lagos: unknown'],
    'why did crude oil production matter in June': ['why: unknown', 'matter: unknown'],
    'crude oil 7 June': ['7: unknown'],
    'Seplat: what was crude oil production in June': ['Seplat: unknown'],
  };
  for (const [text, expected] of Object.entries(cases))
    assert.deepEqual(left(text).blocking, expected, text);
});

test('time and calculations that the intent does not take into account stop it', () => {
  const cases: Record<string, string[]> = {
    'average crude oil production in June': ['average: operation'],
    'crude oil production in June, median': ['median: operation'],
    'crude oil production in 2025': ['2025: time'],
    'crude oil production since June': ['since: time'],
    'crude oil production by June': ['by June: time'],
    'crude oil production from June': ['from June: time'],
    'will crude oil production rise in June': ['will: time', 'rise: operation'],
  };
  for (const [text, expected] of Object.entries(cases))
    assert.deepEqual(left(text).blocking, expected, text);
  // A recognised month that the intent does not use is as bad.
  assert.deepEqual(left('crude oil in June', { uses: ['measure'] }).blocking, ['June: time']);
});

test('something recognised and not used stops the answer, unless it is optional', () => {
  const question = readAndTag('crude oil in June with extra', largeContext);
  const [measure] = question.spans;
  const place = { type: 'place', value: { kind: 'state', id: 'rivers', states: [] } } as const;
  const span = { ...measure, ...place, start: 5, end: 6, tokens: [5], surface: 'extra' } as Span;
  const uses = question.spans;
  const run = (extra: Span) =>
    account(
      { ...question, spans: [...question.spans, extra] },
      { uses },
      largeContext,
    ).blocking.map(({ surface, obstacle, span: own }) => [surface, obstacle, own?.type]);
  assert.deepEqual(run(span), [['extra', 'dimension', 'place']]);
  assert.deepEqual(run({ ...span, optional: true }), []);
});

test('what stands before the question or in another sentence is only mentioned', () => {
  assert.deepEqual(left('Quick favour, what was crude oil production in June?'), {
    blocking: [],
    notUsed: ['favour'],
  });
  assert.deepEqual(left('I am a student. What was crude oil production in June?'), {
    blocking: [],
    notUsed: ['student'],
  });
});

test('a loose reply only mentions words, but not time or a calculation it ignores', () => {
  const loose: Options = { uses: ['measure'], loose: true };
  assert.deepEqual(left('crude oil by Shell', loose), {
    blocking: [],
    notUsed: ['by Shell'],
  });
  assert.deepEqual(left('median crude oil', loose).blocking, ['median: operation']);
});

test('words that an intent claims are used', () => {
  assert.deepEqual(left('crude oil production in June, onshore').blocking, ['onshore: unknown']);
  assert.deepEqual(left('crude oil production in June, onshore', { words: [5] }), nothing);
});

test('capitals mean nothing in a question written in capitals', () => {
  assert.deepEqual(left('WHAT WAS CRUDE OIL PRODUCTION IN JUNE'), nothing);
  assert.deepEqual(left('Crude Oil Production In Rivers In June').blocking, ['Rivers: unknown']);
});
