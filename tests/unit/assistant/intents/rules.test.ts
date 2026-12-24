import assert from 'node:assert/strict';
import test from 'node:test';
import { penaltiesIn, search } from '../../../../src/assistant/intents/rules/passages.ts';
import { trace } from '../../../../src/assistant/pipeline.ts';
import { realContext } from '../../../fixtures/assistant.ts';
import { askBusiness, businessIntents, routeOf } from '../../../fixtures/business-answers.ts';

const { rules } = businessIntents;
const ask = (question: string) =>
  askBusiness(question, { rules: rules as NonNullable<typeof rules> });
const textOf = (question: string) => JSON.stringify(ask(question).blocks);

test('a penalty is given with the act that it is for', () => {
  const response = ask('What is the penalty for building a filling station without approval?');
  const [list] = response.blocks;
  assert.ok(list?.type === 'list' && list.label === 'Penalties');
  assert.ok(list.items.length);
  for (const { text } of list.items) assert.match(text, /build/i);
  assert.match(textOf('fine for building filling station without approval'), /₦10,000,000/);
});

test('when no act fits, all penalties of the route are listed and none is in the title', () => {
  const response = ask('What are the penalties for a filling station?');
  assert.doesNotMatch(response.title, /₦/);
  const [list] = response.blocks;
  assert.ok(list?.type === 'list' && list.items.length > 3);
  assert.equal(list.label, 'Every penalty in the text of this route');
});

test('a penalty for something else than the routes gets no answer', () => {
  for (const question of [
    'What is the fine for gas flaring?',
    'penalty for oil spill',
    'What is the penalty for diverting petrol to another state?',
    'penalty for vandalising a pipeline',
  ])
    assert.notEqual(ask(question).kind, 'answer', question);
});

test('a rule is told with the sentences that limit it', () => {
  const response = ask('Can a business name be used for the Specialised category?');
  assert.match(response.title, /not accepted for the Specialised category/);
  assert.match(JSON.stringify(response.blocks), /Major category/);
  assert.match(textOf('Can I sell cooking gas without a licence?'), /₦50,000,000/);
});

test('a quantity is held against the limit in the text', () => {
  assert.match(
    ask('What if I store more than 500 kg of cooking gas?').title,
    /above the limit of 500/,
  );
  assert.match(
    ask('Can I store 300 kg of cooking gas in my shop?').title,
    /within the limit of 500/,
  );
});

test('what the texts do not say is not made up', () => {
  assert.match(
    textOf('How near can a petrol station be to a school?'),
    /This page gives no distance/,
  );
  assert.equal(ask('How many filling stations need a licence?').kind, 'not_covered');
  assert.equal(ask('Can I sell petrol in jerrycans?').kind, 'not_covered');
});

test('a permit of another regulator is no answer', () => {
  assert.notEqual(ask('how to register with NUPRC').kind, 'answer');
  const { query } = ask('Can a foreign company get an NCEC?');
  assert.ok(query.entities.length);
});

test('a question that names no licence and no business is not guessed', () => {
  for (const question of ['Where do I renew my licence?', 'what comes after licence to establish'])
    assert.notEqual(ask(question).kind, 'answer', question);
});

test('every penalty has an act, a source of its route and stands in its text', () => {
  const all = penaltiesIn(realContext.data);
  assert.ok(all.length > 10);
  for (const { route, text, cites } of all) {
    assert.ok(text.length > 30, text);
    for (const { source } of cites) assert.ok(route.sources.includes(source), source);
    const own = JSON.stringify([route.permits, route.steps, route.stopIf]);
    for (const [amount] of text.matchAll(/₦[\d,]*\d/g)) assert.ok(own.includes(amount), amount);
  }
});

test('the words that name the route decide between texts that fit alike', () => {
  const route = routeOf('lpg-distribution');
  const [best] = search(realContext.data, ['licenc'], [route], ['categor'], []);
  assert.ok(best?.passage.route === route);
  assert.ok(best.text.includes(best.best));
  assert.deepEqual(search(realContext.data, ['zebra'], [route], [], []), []);
});

test('the sentence about what "which" asks for is the answer', () => {
  assert.match(ask('Which portal do I use for a filling station licence?').title, /portal/);
});

test('a word that names another business is not passed over', () => {
  // The inspection is of the station. Counting cars that pass the site is no answer.
  const { kind } = trace(
    'What must a filling station have on site to pass the inspection?',
    realContext,
  ).response;
  assert.equal(kind, 'not_covered');
});
