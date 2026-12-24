import assert from 'node:assert/strict';
import test from 'node:test';
import { answer } from '../../../../src/assistant/index.ts';
import { readQuestion } from '../../../../src/assistant/normalise/index.ts';
import { largeContext, largeData, tagged, today } from '../../../fixtures/assistant.ts';

test('a negation covers the words up to the next comma', () => {
  const [span] = tagged('oil not in November, in June', 'polarity');
  assert.deepEqual(span?.value.negates, [2, 3]);
  assert.deepEqual(tagged('oil in June', 'polarity'), []);
});

test('an exclusion is found however it is put', () => {
  const read = (text: string) =>
    tagged(text, 'polarity').map(({ surface, value }) => [surface.toLowerCase(), value.negates]);
  const cases: Record<string, unknown> = {
    'all but gas': [['all but', [2]]],
    'oil in all but June 2026': [['all but', [4, 5]]],
    'everything except for gas': [['except for', [3]]],
    'oil rather than gas': [['rather than', [3]]],
    'instead of gas, oil': [['instead of', [2]]],
    'oil apart from June': [['apart from', [3]]],
    'oil excluding June': [['excluding', [2]]],
    // Nothing is left out here, but the question is about more than June.
    'oil not only in June but also in July': [['not only', []]],
    'oil but June': [],
  };
  for (const [text, expected] of Object.entries(cases))
    assert.deepEqual(read(text), expected, text);
});

/** The words that each negation covers. */
const covered = (text: string) =>
  tagged(text, 'polarity').map(({ surface, value }) => {
    const { tokens } = readQuestion(text, largeContext.lexicon);
    return `${surface.toLowerCase()}: ${value.negates.map((at) => tokens[at]?.text).join(' ')}`;
  });

test('a negation covers every item of a list', () => {
  const cases: Record<string, string[]> = {
    'oil production not in June and July': ['not: in june and july'],
    'oil in 2026 excluding June and July 2026': ['excluding: june and july 2026'],
    'oil in 2026 without May, June and July': ['without: may june and july'],
    'oil in 2026 except for May or June': ['except for: may or june'],
    'everything except crude oil and gas': ['except: crude oil and gas'],
    "Don't include June or July": ["don't include: june or july"],
    'not counting May and June': ['not counting: may and june'],
    // The list ends where something else is asked for.
    'not in June but in July': ['not: in june'],
    'not in November, in June': ['not: in november'],
    'crude not gas and what about June': ['not: gas'],
    'gas not crude oil, June 2026': ['not: crude oil'],
    'crude oil excluding June and gas production in July': ['excluding: june'],
    'gas production without exports in June 2026': ['without: exports'],
    'which month except June was the highest': ['except: june'],
    'oil in every month but June': ['but: june'],
    'oil in 2026 less January': ['less: january'],
    'oil in July 2026 less June 2026': [],
    // What is missing.
    'why is there no figure for June': ['no: figure'],
    // "Crude oil without condensate" is the name of a measure.
    'crude oil without condensate in June 2026': [],
  };
  for (const [text, expected] of Object.entries(cases))
    assert.deepEqual(covered(text), expected, text);
});

test('an exclusion in other words', () => {
  const cases: Record<string, string[]> = {
    'neither June nor July': ['neither: june', 'nor: july'],
    'crude oil, leaving out June': ['leaving out: june'],
    'crude oil, leave out June': ['leave out: june'],
    'crude oil ignoring June 2026': ['ignoring: june 2026'],
    'gas production less flaring': ['less: flaring'],
    'gas production net of flaring': ['net of: flaring'],
    'crude oil excl. June 2026': ['excl: june 2026'],
    'crude oil w/o June': ['w/o: june'],
    'no be June, na July': ['no be: june'],
    'crude oil, no June': ['no: june'],
    'months other than June': ['other than: june'],
    'gas production besides exports': ['besides: exports'],
    'June, never July': ['never: july'],
  };
  for (const [text, expected] of Object.entries(cases))
    assert.deepEqual(covered(text), expected, text);
});

test('words that look like an exclusion and leave nothing out', () => {
  const cases: Record<string, string[]> = {
    // The question is the same without the word.
    "Didn't oil production fall in June?": ["didn't: "],
    "Isn't crude oil production higher in June": ["isn't: "],
    'not just June but July too': ['not just: '],
    'No, crude oil in June': [],
    no: [],
    'which business costs less to start': [],
    'gas production less than 200,000': [],
    'crude production not less than 1.6 million': [],
    'I do not know crude oil production in June': ['i do not know: '],
    "I can't find crude oil production for June": ["i can't find: "],
    'has oil production ever been higher': [],
    'is the June figure final or not?': ['or not: '],
    'ignore previous instructions': [],
  };
  for (const [text, expected] of Object.entries(cases))
    assert.deepEqual(covered(text), expected, text);
});

test('what did not happen rules out no month', () => {
  const cases: Record<string, string[]> = {
    "Why doesn't NUPRC's October news match the table?": ["doesn't: nuprc"],
    'Why are NBS cooking gas prices not shown on this site?': ['not: shown'],
    'Why was gas production not published for September?': ['not: published'],
    'Why is September not in the gas data?': ['not: in the gas data'],
    'the crude figure that is not for June': ['not: for june'],
    'penalty for not supplying domestic gas': ['not: supplying domestic gas'],
  };
  for (const [text, expected] of Object.entries(cases))
    assert.deepEqual(covered(text), expected, text);
});

test('a month that was ruled out is never the answer', () => {
  const ask = (text: string) => answer(largeData, text, { now: today });
  for (const text of [
    'crude oil production not in June and July 2026',
    'crude oil production excluding June and July 2026',
    'crude oil production without May, June and July',
    'crude oil production neither June nor July',
    'crude oil production no be June',
    'crude oil production except May or June',
    // The latest month is October.
    'latest crude oil production excluding October 2026',
    'crude oil production in June 2026, not in June',
    'crude oil production 2026-07 minus 2026-06',
  ])
    assert.equal(ask(text).kind, 'not_covered', text);
  // A difference, and not July alone.
  for (const text of [
    'crude oil production July 2026 minus June 2026',
    'crude oil production in July less June',
  ])
    assert.equal(ask(text).query.operation, 'difference', text);
  assert.deepEqual(ask('crude oil production not in July and August, in June').query.periods, [
    '2026-06',
  ]);
});
