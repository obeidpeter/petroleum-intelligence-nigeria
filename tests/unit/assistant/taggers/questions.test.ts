import assert from 'node:assert/strict';
import test from 'node:test';
import { tagged } from '../../../fixtures/assistant.ts';

const words = (text: string) =>
  tagged(text, 'question').map(({ value, optional }) => value.word + (optional ? '?' : ''));
const check = (cases: Record<string, string[]>) => {
  for (const [text, expected] of Object.entries(cases))
    assert.deepEqual(words(text), expected, text);
};

test('words that only introduce a question are optional, and all others are not', () => {
  check({
    'What was oil production in June?': ['what?'],
    'How much oil was produced?': ['how-much?'],
    'Which oil production figure is it?': ['which?'],
    'How about oil production?': ['what?'],
    'Why did oil production fall?': ['why'],
    'Who produces the oil?': ['who'],
    'Whose oil is it?': ['who'],
    'Where is the terminal, and when did it open?': ['where', 'when'],
    'How is gas measured?': ['how'],
    'How many rigs are active?': ['how-many'],
    // A kind of gas is asked for, and not a figure.
    'Which gas is it?': ['which'],
  });
});

test('"how much is" asks for a price or for what is there, unless something is measured', () => {
  for (const text of [
    'How much is oil?',
    "How much is Nigeria's oil?",
    'how much be gas',
    'How much is it for crude oil?',
    'How much gas is in Nigeria?',
    'How much oil is there?',
    'How much for crude oil?',
  ])
    assert.deepEqual(words(text), ['how-much-is'], text);
  check({
    'How much is oil production?': ['how-much?'],
    'How much gas is flared?': ['how-much?'],
    'How much is the total?': ['how-much?'],
    // The verb belongs to the next sentence.
    'How much gas does Nigeria use? Is it rising?': ['how-much?'],
  });
});

test('a question what a word means is never about an average', () => {
  for (const text of [
    'What does royalty mean?',
    'what is meant by royalty',
    'What do you mean by royalty?',
    'what does PMS stand for',
    'meaning of royalty',
    'Define royalty',
    'definition of royalty',
    'What does average mean?',
  ])
    assert.deepEqual(words(text), ['meaning'], text);
  check({
    'What was mean oil production in June?': ['what?'],
    'What was the mean of oil production?': ['what?'],
  });
});

test('"how much of" asks for a part, and money is asked for by what is paid', () => {
  check({
    // Not the price of condensate.
    'What was liquids output in October, and how much of it was condensate?': [
      'what?',
      'how-much?',
    ],
    'How much of the August 2026 oil figure is crude and how much is condensate?': [
      'how-much?',
      'how-much?',
    ],
    'How much of our gas is exported?': ['how-much?'],
    'How much is the gas flaring penalty per mscf?': ['how-much-is'],
    'how much be NMDPRA licence to import petrol': ['how-much-is'],
    'How much is a licence to sell gas?': ['how-much-is'],
    'how much is the fee for gas production': ['how-much-is'],
    'How much is oil in barrels a day?': ['how-much?'],
    'How much is crude in Bscf': ['how-much?'],
    'How much is petrol in Kano?': ['how-much-is'],
    'How much is the price of crude oil production licences?': ['how-much-is'],
    'How much is a barrel of oil?': ['how-much-is'],
    'How much crude oil was stolen in 2025?': ['how-much?'],
    'How much crude oil is left?': ['how-much-is'],
    'How much crude is refined here?': ['how-much?'],
    'How much petrol dey sell for Kano?': ['how-much?'],
  });
});

test('other ways to ask why, when and how many', () => {
  check({
    'How come gas production fell in July?': ['why'],
    'What made oil production drop?': ['why'],
    'wetin make gas production fall': ['why'],
    'What led to the fall in gas production?': ['why'],
    'What drove the rise in crude output?': ['why'],
    'What makes a gas plant safe?': ['what?'],
    'By what date must we file the return?': ['when'],
    'Which date is the deadline?': ['when'],
    'What time does the round close?': ['when'],
    'Which day had the highest oil production?': ['which?'],
    'How may barrels of oil were produced in November?': ['how-many'],
    'How may I get a licence?': ['how'],
    'how many months was gas production above 200,000 MMSCF': [],
  });
});

test('what a word means can be asked in many ways', () => {
  for (const text of [
    'LPG meaning',
    'full meaning of PMS',
    'What is the meaning of royalty?',
    'wetin royalty mean',
    'wetin be the meaning of royalty',
    'What does it mean when a figure is provisional?',
    'what is the full form of PMS',
    'PMS stands for what?',
    'What is meant by a daughter station?',
    'What does OPL mean, and is it the same as a PPL?',
    'What does NPT mean on a drilling rig?',
  ])
    assert.deepEqual(
      words(text).filter((word) => word !== 'what?'),
      ['meaning'],
      text,
    );
  check({
    'the average or mean of crude oil production': [],
    'Did you mean crude oil production?': [],
    'What is the mean monthly gas production?': ['what?'],
    'what was the mean?': ['what?'],
  });
});
