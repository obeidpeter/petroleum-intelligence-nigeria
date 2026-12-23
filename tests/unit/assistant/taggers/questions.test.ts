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
