import assert from 'node:assert/strict';
import test from 'node:test';
import { account } from '../../../src/assistant/account/index.ts';
import type { Span } from '../../../src/assistant/contract.ts';
import {
  figurePhrases,
  figureRequests,
  freePhrases,
  openingPhrases,
} from '../../../src/assistant/lexicon/filler.ts';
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
  const { blocking, notUsed } = account(question, { uses: used, ...rest });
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
    'crude oil production in June 2026, full number',
    'domestic gas sales as a share of total gas production in June 2026',
  ])
    assert.deepEqual(left(text), nothing, text);
  // Without a share, "total" asks for a sum.
  assert.deepEqual(left('total crude oil production in June').blocking, ['total: operation']);
  assert.deepEqual(left('how much crude did Total produce in June').blocking, ['Total: operation']);
});

test('a word that narrows the question stops the answer', () => {
  const cases: Record<string, string[]> = {
    'crude oil production by Shell in June': ['by Shell: unknown'],
    "Shell's crude oil production in June": ["Shell's: unknown"],
    'crude oil production in June for the hilly part': ['hilly part: unknown'],
    'crude oil production in June for the northern part': ['northern part: dimension'],
    'crude oil production in June, onshore': ['onshore: unknown'],
    'Seplat crude oil production June': ['Seplat: unknown'],
    'crude oil production near Lagos in June': ['near Lagos: dimension'],
    'why did crude oil production matter in June': ['why: question', 'matter: unknown'],
    'crude oil 7 June': ['7 June: time'],
    'Seplat: what was crude oil production in June': ['Seplat: unknown'],
  };
  for (const [text, expected] of Object.entries(cases))
    assert.deepEqual(left(text).blocking, expected, text);
});

test('time and calculations that the intent does not take into account stop it', () => {
  const cases: Record<string, string[]> = {
    'average crude oil production in June': ['average: operation'],
    'crude oil production in June, median': ['median: operation'],
    'crude oil production early in 2025': ['early: time'],
    'crude oil production since the war': ['since: time', 'war: unknown'],
    'crude oil production by June': ['by June: time'],
    // "Crude oil production from June" goes on to the latest month, and so "from" is read.
    'crude oil production figures from June': ['from June: time'],
    'will crude oil production rise in June': ['will: time', 'rise: operation'],
  };
  for (const [text, expected] of Object.entries(cases))
    assert.deepEqual(left(text).blocking, expected, text);
  // A recognised month that the intent does not use is as bad.
  assert.deepEqual(left('crude oil in June', { uses: ['measure'] }).blocking, ['June: time']);
});

test('something recognised and not used stops the answer, unless it is optional', () => {
  const question = readAndTag('crude oil in June, extra', largeContext);
  const [measure] = question.spans;
  const place = { type: 'place', value: { kind: 'state', id: 'rivers', states: [] } } as const;
  const span = { ...measure, ...place, start: 4, end: 5, tokens: [4], surface: 'extra' } as Span;
  const uses = question.spans;
  const run = (extra: Span) =>
    account({ ...question, spans: [...question.spans, extra] }, { uses }).blocking.map(
      ({ surface, obstacle, span: own }) => [surface, obstacle, own?.type],
    );
  assert.deepEqual(run(span), [['extra', 'dimension', 'place']]);
  assert.deepEqual(run({ ...span, optional: true }), []);
});

test('a word counts the same wherever it stands', () => {
  // Every sentence, and every part of one, has to be understood.
  for (const text of [
    'Offshore. What was crude oil production in June?',
    'What was crude oil production in June? Offshore.',
    'Crude oil in June; offshore',
    'offshore, crude oil in June',
    'crude oil in June, offshore please',
    'OFFSHORE FIGURES ONLY. CRUDE OIL PRODUCTION IN JUNE',
    'offshore: crude oil in June',
    'Crude oil in June (offshore)',
  ])
    assert.deepEqual(
      left(text).blocking.map((item) => item.toLowerCase()),
      ['offshore: unknown'],
      text,
    );
});

test('phrases that only introduce a question may be left out, and some are mentioned', () => {
  for (const text of [
    'Quick favour, what was crude oil production in June?',
    'Hello! Can you help me with crude oil production in June?',
    'I would like to know crude oil production in June',
    'Do you have the crude oil production data for June?',
    "What was the country's crude oil production in June?",
    'crude oil production across Nigeria in June',
    'Kindly share the crude oil production figures for June with me',
  ])
    assert.deepEqual(left(text), nothing, text);
  assert.deepEqual(left('I am a student. What was crude oil production in June?').notUsed, [
    'student',
  ]);
  assert.deepEqual(left('My name is Jude, what was crude oil production in June?').notUsed, [
    'Jude',
  ]);
});

test('the small words before a calculation may be left out', () => {
  const uses = ['measure', 'period', 'operation'] as const;
  for (const text of [
    'Which month may have had the highest crude oil production in 2026?',
    'Which quarter had the lowest crude oil production in 2026?',
    'What is the gap between the highest and the lowest crude oil production in 2026?',
    'Could you please compare crude oil production in May and June 2026?',
  ])
    assert.deepEqual(left(text, { uses: [...uses] }).blocking, [], text);
});

test('the same words are no phrase where they say something', () => {
  const cases: Record<string, string> = {
    'how much crude oil does Nigeria have in June': 'have',
    'how much crude oil can we produce in June': 'can',
    'how much crude oil production does the country need in June': 'need',
    'how much did Nigeria get from crude oil production in June': 'get from',
    'crude oil production figures from June': 'from June',
    'I want to produce crude oil in June': 'to',
    'crude oil production in the US in June': 'the US',
    'crude oil production for us in June, says IT': 'says IT',
    "Total's crude oil production in June": "Total's",
    "what was each country's crude oil production in June": "each country's",
    'My name is Shell, crude oil production in June': 'My name is Shell',
  };
  for (const [text, word] of Object.entries(cases)) {
    const words = left(text).blocking.map((item) => item.replace(/: \w+$/, ''));
    assert.ok(
      words.some((item) => word.endsWith(item)),
      `${text}: ${words.join(', ')}`,
    );
  }
});

test('every phrase that may be left out is written correctly', () => {
  // A word with a hyphen would never be found, and neither would an unknown condition.
  const part = /^(\((used|done|quantity|figure|word|way|before|end)\)|(\*|[a-z]+(\|[a-z]+)*)\??)$/;
  for (const phrase of [...freePhrases, ...openingPhrases, ...figureRequests, ...figurePhrases])
    for (const item of phrase.split(' ')) assert.match(item, part, phrase);
});

test('a loose reply only mentions words, but not time or a calculation it ignores', () => {
  const loose: Options = { uses: ['measure'], loose: true };
  assert.deepEqual(left('crude oil by Shell', loose), {
    blocking: [],
    notUsed: ['by Shell'],
  });
  assert.deepEqual(left('median crude oil', loose).blocking, ['median: operation']);
  assert.deepEqual(left('crude oil in 2025', loose).blocking, ['2025: time']);
  // Also when a tagger read them.
  assert.deepEqual(left('crude oil in June 2026', loose).blocking, ['June 2026: time']);
  assert.deepEqual(left('average crude oil', loose).blocking, ['average: operation']);
  assert.deepEqual(left('crude oil by month', loose).blocking, ['by month: operation']);
});

test('a word for a calculation that has another sense here does not stop a loose reply', () => {
  const loose: Options = { uses: ['measure'], loose: true };
  for (const [text, word] of [
    ['minimum distance to crude oil', 'minimum distance'],
    ['top up crude oil', 'top up'],
    ['a flat fee for crude oil', 'flat fee'],
    ['list crude oil', 'list'],
  ] as const) {
    assert.deepEqual(left(text, loose).blocking, [], text);
    assert.ok(left(text, loose).notUsed.join(' ').startsWith(word), text);
    // A figure is another matter.
    assert.notDeepEqual(left(text, { uses: ['measure'] }).blocking, [], text);
  }
});

test('a question word that nobody uses stops a loose reply as well', () => {
  for (const word of ['who', 'why', 'where', 'how', 'when'])
    assert.deepEqual(left(`${word} crude oil by Shell`, { uses: ['measure'], loose: true }), {
      blocking: [`${word}: question`],
      notUsed: ['by Shell'],
    });
  const uses: Options['uses'] = ['measure', 'question'];
  assert.deepEqual(left('who crude oil', { uses, loose: true }), nothing);
  // A definition does not say how much. A figure does, so there the words are free.
  for (const words of ['how much', 'how many'])
    assert.deepEqual(left(`${words} crude oil`, { uses: ['measure'], loose: true }).blocking, [
      `${words}: question`,
    ]);
  assert.deepEqual(left('how much crude oil', { uses: ['measure'] }), nothing);
});

test('words that an intent claims are used', () => {
  assert.deepEqual(left('crude oil production in June, onshore').blocking, ['onshore: unknown']);
  assert.deepEqual(left('crude oil production in June, onshore', { words: [5] }), nothing);
});

test('"they" is nobody in front of what is done, and somebody elsewhere', () => {
  assert.deepEqual(left('crude oil wey dem produce for June'), nothing);
  assert.deepEqual(left('the crude oil they produced in June'), nothing);
  assert.notDeepEqual(left('crude oil production in June for them').blocking, []);
  assert.deepEqual(left('provide crude oil production in June'), nothing);
});

test('capitals mean nothing in a question written in capitals', () => {
  assert.deepEqual(left('WHAT WAS CRUDE OIL PRODUCTION IN JUNE'), nothing);
  assert.deepEqual(left('Crude Oil Production In Rivers In June').blocking, ['Rivers: dimension']);
});
