import assert from 'node:assert/strict';
import test from 'node:test';
import {
  askAddress,
  cleanQuestion,
  isQuestion,
  longestQuestion,
  problemWith,
  questionIn,
  tooLongQuestion,
} from '../../../src/shared/asking.ts';

test('a question goes into the address behind the "#" and comes out as it was', () => {
  for (const question of [
    'What is “condensate”?',
    'Gas & light: 100% of it, #1 / 2 = ?',
    'a=b&q=c',
    'Ẹ̀kọ́ 🛢',
  ]) {
    const url = new URL(askAddress(question), 'https://site.example');
    assert.equal(url.pathname + url.search, '/ask');
    assert.equal(questionIn(url.hash), question);
  }
  // Half of an emoji cannot be written, and must not break the page.
  assert.equal(questionIn(new URL(askAddress('a \uD83D b'), 'https://a.b').hash), 'a \uFFFD b');
});

test('signs that nobody sees are no part of a question', () => {
  assert.equal(cleanQuestion('  What is\n a\tbarrel? '), 'What is a barrel?');
  // These turn round what follows them, so that a page would show other words than it asks.
  assert.equal(cleanQuestion('What is a barrel? \u202eevil\u2066'), 'What is a barrel? evil');
  assert.equal(cleanQuestion('gas\u200b \ufeffflared\u00ad\u0000'), 'gas flared');
  assert.equal(cleanQuestion('Ẹ̀kọ́ ₦5'), 'Ẹ̀kọ́ ₦5');
  for (const nothing of ['\u200b\u200b', '\u2060', '\u3164', ' \u0007 '])
    assert.equal(cleanQuestion(nothing), '');
  assert.equal(questionIn('#q=%E2%80%8B%E2%80%8B'), undefined);
  assert.equal(questionIn('#q=a%20%E2%80%AEb'), 'a b');
});

test('an empty question and one that is too long are not asked', () => {
  assert.equal(problemWith('x'.repeat(longestQuestion)), undefined);
  assert.equal(problemWith('x'.repeat(longestQuestion + 1)), tooLongQuestion);
  assert.match(problemWith('') ?? '', /first/);
});

test('any other end of an address is no question', () => {
  for (const hash of ['', '#', '#q=', '#q=%20', '#examples', '#x=1&q=gas'])
    assert.equal(questionIn(hash), undefined, hash);
  assert.equal(questionIn('#q=50% of gas'), '50% of gas');
});

test('words that read like a question are told from names to look up', () => {
  for (const words of [
    'who regulates filling stations',
    'How much oil?',
    'petrol price today?',
    'what’s a barrel',
    ' compare oil and gas ',
  ])
    assert.ok(isQuestion(words), words);
  for (const words of [
    '',
    '?',
    'gas',
    'filling station',
    'Bonny?',
    'how much',
    'island field well',
  ])
    assert.ok(!isQuestion(words), words);
});
