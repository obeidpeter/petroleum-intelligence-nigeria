import assert from 'node:assert/strict';
import test from 'node:test';
import {
  firstUnderstood,
  fitting,
  isUnderstood,
  saidIn,
  smallWords,
  oneOf,
} from '../../../../src/assistant/intents/subject-words.ts';
import { confidence } from '../../../../src/assistant/intents/confidence.ts';
import { readAndTag } from '../../../../src/assistant/pipeline.ts';
import { largeContext } from '../../../fixtures/assistant.ts';

const read = (text: string) => readAndTag(text, largeContext);
const said = (text: string, names?: ReadonlyMap<number, string>) => saidIn(read(text), names);

test('one form of a word in a list is enough', () => {
  const list = oneOf('regulate licence', 'pay come');
  for (const word of 'regulates regulated regulating licences paying coming'.split(' '))
    assert.ok(said(word).has(list), word);
  for (const word of 'regular licensee payroll'.split(' ')) assert.ok(!said(word).has(list), word);
});

test('a word with another meaning is not a form of a listed one', () => {
  assert.ok(!said('news').has(oneOf('no')));
  assert.ok(!said('thing').has(oneOf('the')));
  assert.ok(!said('need').has(oneOf('no')));
});

test('no question word and no negation is a small word', () => {
  for (const word of 'who what which when where why how no not never only except'.split(' '))
    assert.ok(!said(word).has(smallWords), word);
});

test('the words of a question keep their places', () => {
  const question = said('who regulates the depot');
  assert.deepEqual(question.places(oneOf('regulate')), [1]);
  assert.deepEqual(question.places(oneOf('who'), smallWords), [0, 2]);
  assert.ok(question.has(oneOf('gas'), oneOf('depot')));
  assert.ok(!question.has(oneOf('gas')));
});

test('a name stands for all the words it is made of', () => {
  const names = new Map([
    [2, 'cac'],
    [3, 'cac'],
    [4, 'cac'],
  ]);
  const question = said('what does corporate affairs commission do', names);
  assert.equal(question.text, 'what does cac do');
  assert.deepEqual(question.places(oneOf('cac')), [2, 3, 4]);
  assert.ok(!question.has(oneOf('commission')));
});

test('an entry fits when a word of every list is there and the order is right', () => {
  const table = [
    { id: 'who', asks: ['who which', 'depot'], knows: 'fuel' },
    { id: 'start', asks: ['depot'], test: /^depot/ },
  ];
  const ids = (text: string) => fitting(table, said(text)).map(({ entry }) => entry.id);
  assert.deepEqual(ids('who runs the depot'), ['who']);
  assert.deepEqual(ids('depot, who runs it'), ['who', 'start']);
  assert.deepEqual(ids('who runs it'), []);

  // An entry knows the words that it asks for and the further ones.
  const [first] = fitting(table, said('which fuel depot'));
  assert.deepEqual(said('which fuel depot in Kano').places(first?.knows ?? oneOf()), [0, 1, 2]);
});

test('the first candidate that leaves nothing out replies', () => {
  const question = read('who regulates the depot');
  const claim = (...indexes: number[]) => ({
    score: confidence.certain,
    reason: 'a test',
    uses: [],
    words: indexes,
  });
  assert.ok(isUnderstood(question, claim(0, 1, 2, 3)));
  assert.ok(!isUnderstood(question, claim(0, 1, 2)));

  const some = [claim(0, 2), claim(0, 1, 2, 3), claim(0, 1, 2, 3)];
  const found = firstUnderstood(question, some, (own) => own);
  assert.equal(found?.candidate, some[1]);
  assert.equal(found?.score.score, confidence.certain);
});

test('a candidate that leaves a word out does not stand in the way of another intent', () => {
  const question = read('who regulates the depot');
  const claim = { score: confidence.certain, reason: 'a test', uses: [], words: [0] };
  const found = firstUnderstood(question, [claim], (own) => own);
  assert.equal(found?.score.score, confidence.weak);
  assert.equal(
    firstUnderstood(question, [], () => claim),
    undefined,
  );
});
