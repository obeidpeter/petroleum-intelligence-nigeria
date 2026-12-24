import assert from 'node:assert/strict';
import test from 'node:test';
import type { AskResponse } from '../../../../src/assistant/contract.ts';
import { realContext } from '../../../fixtures/assistant.ts';
import { askBusiness, businessIntents, routesIn } from '../../../fixtures/business-answers.ts';

const { choosing } = businessIntents;
const ask = (question: string) =>
  askBusiness(question, { choosing: choosing as NonNullable<typeof choosing> });
const { routes } = realContext.data;
const costed = routes.filter(({ startup }) => startup);
const open = routes.filter(({ startup }) => !startup);
const textOf = (response: AskResponse) => JSON.stringify(response.blocks);

test('the list has every route, and which of them has no total', () => {
  const response = ask('Which business routes are there?');
  assert.deepEqual(routesIn(response).toSorted(), routes.map(({ id }) => id).toSorted());
  assert.deepEqual(
    routesIn(ask('Which businesses have no total cost?')).toSorted(),
    open.map(({ id }) => id).toSorted(),
  );
});

test('the cheapest is the lowest range, and only of the routes with a total', () => {
  const [first] = costed.toSorted((a, b) => (a.startup?.low ?? 0) - (b.startup?.low ?? 0));
  const response = ask('What is the cheapest business to start?');
  assert.ok(response.title.startsWith(`${first?.name}: ₦`), response.title);
  assert.match(response.interpretation, /Only routes with a total can be compared/);
  for (const { name } of open) assert.ok(textOf(response).includes(name), name);
  assert.match(textOf(response), /does not make them cheaper or more expensive/);
});

test('a budget is held against the low end, and the routes without a total are named', () => {
  for (const [question, budget] of [
    ['What can I start with ₦2m?', 2e6],
    ['Which business can I start with 6 million naira?', 6e6],
    ['I have 50 million naira, which business?', 5e7],
  ] as const) {
    const { title } = ask(question);
    const fits = costed.filter(
      ({ startup, workingCapital }) => (startup?.low ?? 0) + (workingCapital?.low ?? 0) <= budget,
    );
    assert.deepEqual(
      costed.filter(({ name }) => title.includes(name)),
      fits,
      question,
    );
  }
  for (const { name } of open)
    assert.ok(textOf(ask('What can I start with ₦2m?')).includes(name), name);
});

test('two routes stand side by side, without a recommendation', () => {
  const response = ask('Which is better, a gas shop or gas software?');
  assert.deepEqual(routesIn(response).toSorted(), ['gas-logistics-software', 'lpg-distribution']);
  assert.match(textOf(response), /does not say which business to choose/);
  const mixed = ask('compare a gas shop and a filling station');
  assert.match(mixed.title, /no total for Petrol and diesel filling station$/);
});

test('what an amount covers is another question than what it buys', () => {
  assert.notEqual(ask('what does the 8 million cover for gas shop').kind, 'answer');
});

test('what the costs are based on is told in the words of the guide', () => {
  const response = ask('Are the costs official?');
  assert.match(response.title, /^Fees are official\. Other costs are planning allowances/);
  assert.match(response.links[0]?.label ?? '', /^See the guide section/);
});

test('a question about one route is left to the other intents', () => {
  for (const question of ['How do I start a gas shop?', 'How much is a filling station licence?'])
    assert.equal(ask(question).kind, 'not_covered', question);
});
