import assert from 'node:assert/strict';
import test from 'node:test';
import { askAddress, isQuestion, questionIn } from '../../../src/shared/asking.ts';

test('a question goes into the address behind the "#" and comes out as it was', () => {
  for (const question of [
    'What is “condensate”?',
    'Gas & light: 100% of it, #1 / 2 = ?',
    'a=b&q=c',
    'Ẹ̀kọ́ 🛢️',
    'one\ntwo',
  ]) {
    const url = new URL(askAddress(question), 'https://site.example');
    assert.equal(url.pathname + url.search, '/ask');
    assert.equal(questionIn(url.hash), question);
  }
  // Half of an emoji cannot be written, and must not break the page.
  assert.equal(questionIn(new URL(askAddress('a \uD83D b'), 'https://a.b').hash), 'a \uFFFD b');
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
