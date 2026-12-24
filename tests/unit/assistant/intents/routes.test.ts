import assert from 'node:assert/strict';
import test from 'node:test';
import type { AskResponse } from '../../../../src/assistant/contract.ts';
import { realContext } from '../../../fixtures/assistant.ts';
import { askBusiness, businessIntents, routeOf } from '../../../fixtures/business-answers.ts';

const { routes } = businessIntents;
const ask = (question: string) =>
  askBusiness(question, { routes: routes as NonNullable<typeof routes> });
const labels = ({ blocks }: AskResponse) => blocks.map(({ label }) => label);
const listIn = ({ blocks }: AskResponse, label: string) => {
  const list = blocks.find((block) => block.type === 'list' && block.label === label);
  return list?.type === 'list' ? list.items.map(({ text }) => text) : [];
};

test('every route can be started, with its cost or why there is none, and its permits', () => {
  for (const { id, name, startup, permits } of realContext.data.routes) {
    const response = ask(`How do I start this business: ${name}?`);
    assert.deepEqual([response.kind, response.query.entities], ['answer', [`route/${id}`]], name);
    assert.match(
      response.title,
      startup ? /₦[\d,]+ to ₦[\d,]+ to start$/ : /what it takes to start$/,
    );
    assert.ok(
      labels(response).includes(startup ? 'Planning allowances, not quotes' : 'What it costs'),
    );
    const listed = listIn(response, 'Permits, in order');
    assert.ok(listed.length > 2 && listed.length <= permits.length, name);
  }
});

test('the permits stand in the order of the route, with who gives them', () => {
  const response = ask('Which licences do I need for a filling station?');
  assert.equal(
    response.title,
    'Petrol and diesel filling station: Licence to establish (LTE), licence to construct (LTC) and licence to operate (LTO), from NMDPRA',
  );
  assert.equal(response.query.operation, 'list');
  const listed = listIn(response, 'Permits, in order');
  const { permits } = routeOf('filling-station');
  assert.equal(listed.length, permits.length);
  permits.forEach(({ title, authority }, index) =>
    assert.ok(listed[index]?.startsWith(`${index + 1}. ${title}, ${authority}`), title),
  );
});

test('a licence that several businesses have is told for each, and the order is that of the route', () => {
  for (const question of [
    'licence to construct',
    'licence to operate',
    'Do I get the licence to construct before the licence to establish?',
  ])
    assert.equal(ask(question).title, 'For which business?', question);
  const order = 'Licence to establish (LTE), licence to construct or install (LTC)';
  for (const question of [
    'For an LPG plant, what is first, the licence to construct or the licence to establish?',
    'In which order do the licences for an LPG refilling plant come?',
  ])
    assert.ok(ask(question).title.includes(order), question);
});

test('which permit is needed is answered with permits, whoever the customer is', () => {
  const { title, query } = ask(
    'Which permit do I need to maintain pumps for an upstream operator?',
  );
  assert.deepEqual(query.entities, ['route/oilfield-equipment-maintenance']);
  assert.match(title, /permit/i);
});

test('a workshop has other permits than a station', () => {
  const titles = (question: string) => listIn(ask(question), 'Permits, in order').join();
  const workshop = titles('What permits does a CNG conversion workshop need?');
  const station = titles('What permits does a CNG filling station need?');
  assert.ok(workshop.includes('Workshop: ') && !workshop.includes('Station: '));
  assert.ok(station.includes('Station: ') && !station.includes('Workshop: '));
});

test('one permit by its name is told in full', () => {
  const response = ask('Does a filling station need an environmental assessment?');
  assert.match(response.title, /^Mandatory Environmental Site Assessment \(MESA\)/);
  assert.ok(labels(response).includes('Official fee'));
});

test('where the work is done decides which regulator gives the permit', () => {
  const title = (place: string) =>
    ask(`Which permit do I need to calibrate tanks at a ${place}?`).title;
  assert.match(title('flow station'), /\(OGISP\)/);
  assert.match(title('depot'), /\(MDOGISP\)/);
});

test('who gives a permit is a body, and the permit in question comes first', () => {
  const plant = ask('Who approves an LPG refilling plant?');
  assert.match(plant.title, /^NMDPRA: /);
  assert.ok(plant.query.entities.includes('body/nmdpra'));
  assert.match(ask('who approves truck calibration').title, /tank calibration, from NMDPRA$/);
});

test('how long a permit lasts has its condition, and what comes back', () => {
  const response = ask('How long is a filling station licence valid?');
  assert.match(
    response.title,
    /31 December of the year of issue, unless the licence says otherwise$/,
  );
  assert.ok(listIn(response, 'How long it lasts').length > 1);
  assert.ok(labels(response).includes('What comes back'));
  // The time that the work takes is in none of the texts.
  assert.equal(ask('how long to build a filling station').kind, 'not_covered');
});

test('a renewal has an amount only where a text has one', () => {
  const renewal = ask('How much does it cost to renew a filling station licence every year?');
  assert.match(renewal.title, /^Renewal costs ₦/);
  assert.equal(ask('How much is the renewal of the LPG shop licence?').kind, 'not_covered');
});

test('the reasons not to start are those of the route, all of them', () => {
  const response = ask('What are the risks of a filling station?');
  assert.deepEqual(
    listIn(response, 'Do not start if one of these is true'),
    routeOf('filling-station').stopIf,
  );
});

test('advice of the site is not passed off as a rule', () => {
  const response = ask('How do I get my first customer for fuel haulage?');
  assert.match(JSON.stringify(response.blocks), /site’s own guidance, not a rule/);
});

test('a town is taken into account, and what the site does not know about it is said', () => {
  const response = ask('Which licence do I need to open a gas shop in Aba?');
  const [block] = response.blocks.filter(({ label }) => label === 'Aba');
  assert.ok(block?.type === 'text');
  assert.match(block.text, /Nothing here is only about Aba.*not covered/);
});

test('an amount and a penalty are left to the other intents', () => {
  for (const question of [
    'How much is the filling station licence?',
    'What is the penalty for selling petrol without a licence?',
    'number of licensed LPG plants',
    'Who regulates filling stations?',
  ])
    assert.equal(ask(question).kind, 'not_covered', question);
});
