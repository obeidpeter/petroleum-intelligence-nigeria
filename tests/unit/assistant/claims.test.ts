// What a question says beside its figure and its months, see src/assistant/intents/claims.ts.
import assert from 'node:assert/strict';
import test from 'node:test';
import type { SeriesView } from '../../../src/assistant/contract.ts';
import {
  countWords,
  directionMeant,
  isYesNo,
  openingVerb,
  unitAskedFor,
  unitWords,
  wordBefore,
} from '../../../src/assistant/intents/claims.ts';
import { readAndTag } from '../../../src/assistant/pipeline.ts';
import { spansOf } from '../../../src/assistant/taggers/span.ts';
import { largeContext, tagged } from '../../fixtures/assistant.ts';
import { makeView } from '../../fixtures/view.ts';

const read = (text: string) => readAndTag(text, largeContext);
const oil = makeView('rate', 'kb/d', '2026-01', [1]);
const gas = makeView('volume', 'MMSCF', '2026-01', [1]);
const price = makeView('price', 'US$/barrel', '2026-01', [1]);
const rigs = makeView('count', 'rigs', '2026-01', [1]);

test('a question for a yes or a no begins with a verb', () => {
  for (const text of [
    'Did oil production rise in June?',
    'please, is gas production falling?',
    'I read about rigs. Were there more in March?',
    'Hello, has crude gone up?',
  ])
    assert.equal(isYesNo(read(text)), true, text);
  for (const text of [
    'How much did oil production rise in June?',
    'What was oil production in June?',
    'oil production did rise in June',
    'by how much has gas production fallen',
  ])
    assert.equal(isYesNo(read(text)), false, text);
});

test('only a verb at the start is claimed, and never a name', () => {
  assert.deepEqual(openingVerb(read('is it rising')), [0]);
  assert.deepEqual(openingVerb(read('Forcados production trend')), []);
});

test('a unit is the one asked for, the own one, or fits no figure of the measure', () => {
  const asked = (view: SeriesView, text: string) => unitAskedFor(view, tagged(text, 'unit'));
  assert.equal(asked(gas, 'gas production'), undefined);
  assert.equal(asked(gas, 'gas production in Bscf'), 'Bscf');
  assert.equal(asked(gas, 'gas production per day'), 'MMSCF/d');
  assert.equal(asked(oil, 'oil production per day'), undefined);
  assert.equal(asked(price, 'price per barrel'), undefined);
  assert.equal(asked(price, 'price per day'), null);
  assert.equal(asked(gas, 'gas production in Bscf and in MMSCF'), null);
  // A longer month has more barrels at the same pace, so a rate stays one. A total does not.
  const barrels = tagged('crude oil production in barrels', 'unit');
  assert.equal(unitAskedFor(oil, barrels), 'barrels a day');
  assert.equal(unitAskedFor(oil, barrels, true), 'barrels');
  assert.equal(unitAskedFor(price, tagged('price in naira', 'unit')), 'naira');
  assert.equal(unitAskedFor(oil, tagged('crude oil production in naira', 'unit')), 'naira');
});

test('the word before a time says how the time is meant', () => {
  const before = (text: string) => {
    const question = read(text);
    const [period] = spansOf(question, 'period');
    const measures = spansOf(question, 'measure');
    return wordBefore(question, period?.start ?? 0, measures);
  };
  assert.equal(before('Is crude oil production higher than in June 2026?'), 'than');
  assert.equal(before('crude oil production compared with that of the June 2026'), 'with');
  assert.equal(before('was it above crude oil production in June 2026'), 'above');
  assert.equal(before('June 2026'), '');
});

test('every rig that is counted is drilling', () => {
  const claimed = (view: SeriesView, text: string) => {
    const question = read(text);
    const [measure] = spansOf(question, 'measure');
    assert.ok(measure, text);
    return [
      unitWords(question, measure, view).map((index) => question.tokens[index]?.text),
      countWords(question, [measure], view).map(({ surface }) => surface),
    ];
  };
  assert.deepEqual(claimed(rigs, 'how many drilling rigs were active in June'), [
    ['drilling'],
    ['how many'],
  ]);
  assert.deepEqual(claimed(rigs, 'how many active rigs were there in June'), [[], ['how many']]);
  assert.deepEqual(claimed(oil, 'drilling and crude oil production in June'), [[], []]);
});

test('worse means more only where more is worse', () => {
  const measureOf = (id: string) => largeContext.measures.get(id)?.measure;
  const [crude, flared] = [measureOf('crude'), measureOf('gas-flared')];
  assert.equal(directionMeant('getting worse', 'down', crude), 'down');
  assert.equal(directionMeant('getting worse', 'down', flared), 'up');
  assert.equal(directionMeant('improved', 'up', flared), 'down');
  assert.equal(directionMeant('better', 'up', crude), 'up');
  assert.equal(directionMeant('better', 'up', price.measure), undefined);
  assert.equal(directionMeant('rose', 'up', flared), 'up');
  assert.equal(directionMeant('better', undefined, undefined), undefined);
});
