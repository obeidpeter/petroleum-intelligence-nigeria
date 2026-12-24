import assert from 'node:assert/strict';
import test from 'node:test';
import { distinct, linesOf, perText } from '../../../../src/assistant/intents/fee-lines.ts';
import { trace } from '../../../../src/assistant/pipeline.ts';
import { realContext } from '../../../fixtures/assistant.ts';
import {
  amountOf,
  askBusiness,
  businessIntents,
  hasAmount,
} from '../../../fixtures/business-answers.ts';

const { fees } = businessIntents;
const ask = (question: string) => askBusiness(question, { fees: fees as NonNullable<typeof fees> });
const fee = (row: string) => `nmdpra-fees-2024/${row}`;
const tableIn = (question: string) => {
  const table = ask(question).blocks.find((block) => block.type === 'table');
  assert.ok(table?.type === 'table', question);
  return table;
};

test('one fee is the title, with its row of the schedule as the source', () => {
  const response = ask('How much is the licence to establish a filling station?');
  assert.equal(response.title, `Licence to establish (LTE): ${amountOf(fee('second-13-1')).text}`);
  assert.equal(
    response.interpretation,
    'Petrol and diesel filling station, business route: official fees.',
  );
  assert.deepEqual(response.query, {
    intent: 'route',
    operation: 'describe',
    measures: [],
    periods: [],
    entities: ['route/filling-station'],
  });
  const [source] = response.citations;
  assert.equal(source?.id, 'nmdpra-fees-regulations-2024');
  assert.ok(source.locators?.length);
  assert.deepEqual(
    response.links.map(({ label }) => label.replace(/ ".*/, '')),
    ['See the business route', 'See the fee table'],
  );
});

test('a service charge is added in its own column, and never left out of the title', () => {
  const response = ask('How much is NUPRC major category permit?');
  assert.match(response.title, /₦31,250 and a service charge of ₦2,500, together ₦33,750$/);
  const { columns, rows } = tableIn('How much is NUPRC major category permit?');
  assert.deepEqual(
    columns.map(({ label }) => label),
    ['For', 'Fee', 'Service charge', 'Together'],
  );
  assert.deepEqual(rows[0]?.slice(1), [31_250, 2_500, 33_750]);
});

test('naira and dollars have a column each, and are never added up', () => {
  const { columns, rows } = tableIn('how much be CNG station licence');
  const naira = columns.findIndex(({ unit }) => unit === 'naira');
  const dollars = columns.findIndex(({ unit }) => unit === 'US$');
  assert.ok(naira > 0 && dollars > 0);
  for (const row of rows) assert.notEqual(row[naira] === null, row[dollars] === null);
});

test('where the amount depends on a choice, every option is shown', () => {
  const plant = ['t1', 't2', 't3', 't4'].map((band) => fee(`second-16-1-${band}`));
  const open = ask('How much is the licence to establish an LPG refilling plant?');
  assert.ok(plant.every((row) => hasAmount(open, row)));
  assert.match(open.title, /by size, class or category/);
  // With a size, only that of its band. A sentence below it may name the lowest and the highest.
  const own = ask('licence to establish fee for a 30 tonne lpg plant');
  assert.deepEqual(
    plant.map((row) => hasAmount(own, row, own.title)),
    [false, false, true, false],
  );
});

test('a size between two bands is not put into one of them', () => {
  const response = ask('licence to establish fee for 5.05 tonne lpg plant');
  assert.match(response.title, /by size, class or category/);
  assert.match(JSON.stringify(response.blocks), /No fee here is for exactly 5.05 tonnes/);
});

test('a fee per step or per tank is worked out in sight', () => {
  const calcOf = (question: string) => {
    const calc = ask(question).blocks.find((block) => block.type === 'calc');
    assert.ok(calc?.type === 'calc', question);
    return [calc.value, calc.text];
  };
  assert.deepEqual(calcOf('LTO fee for a station with 60,000 litres of storage'), [
    200_000,
    '₦100,000 for the first 20,000 litres and 2 × ₦50,000 for the further steps is ₦200,000.',
  ]);
  // 60,001 litres are part of a further step.
  assert.equal(calcOf('LTO fee for a station with 60,001 litres of storage')[0], 250_000);
  assert.equal(calcOf('LTO fee for a station with 5,000 litres of storage')[0], 100_000);
  // The fee is for each million of capital, or part of it.
  assert.equal(calcOf('CAC fee for a company with 4.5 million share capital')[0], 50_000);
});

test('a size that decides one fee of many is not the answer to all of them', () => {
  const { title } = ask('fee for petrol station with 3 tanks');
  assert.match(title, /official fees, each for its own/);
});

test('the fee of a new outlet is not given for a renewal', () => {
  const { kind, title } = ask('How much is the renewal of a filling station licence to operate?');
  assert.equal(kind, 'not_covered');
  assert.doesNotMatch(title, /₦/);
});

test('the fee of a new licence says that it is not that of a renewal', () => {
  const establish = ask('How much is it to renew a licence to establish a filling station?');
  assert.match(establish.title, /^Revalidation costs ₦[\d,]+\. New: Licence to establish/);
  const construct = ask('What does the renewal of a filling station licence to construct cost?');
  assert.equal(
    construct.title,
    `This site has no renewal fee for this licence. New: Licence to construct (LTC): ${amountOf(fee('second-13-2')).text}`,
  );
  for (const { blocks } of [establish, construct])
    assert.ok(blocks.some(({ label }) => label === 'About a renewal'));
  // The whole assistant does not say the renewal of another licence instead.
  const whole = trace(
    'How much is it to renew a licence to establish a filling station?',
    realContext,
  );
  assert.equal(whole.response.title, establish.title);
});

test('a licence without a business is asked back, with questions that work', () => {
  const { kind, options = [] } = ask('How much is the licence to operate?');
  assert.equal(kind, 'clarify');
  assert.ok(options.length > 1);
  for (const { question } of options) assert.equal(ask(question).kind, 'answer', question);
});

test('our allowances are called that, and never stand in a table of fees', () => {
  for (const question of [
    'How much do I need to start a cooking gas shop?',
    'What will the premises of a gas shop cost?',
  ]) {
    const tables = ask(question).blocks.filter((block) => block.type === 'table');
    assert.deepEqual(
      tables.map(({ label }) => label),
      ['Planning allowances, not quotes'],
    );
  }
});

test('without a total nothing is added up, and the quotes to ask for are named', () => {
  const response = ask('How much do I need to open a filling station?');
  assert.match(response.title, /no total, because part of it needs a quote$/);
  assert.ok(
    response.blocks.some((block) => block.type === 'list' && block.label === 'Ask for a quote'),
  );
  assert.ok(!response.blocks.some((block) => block.type === 'calc'));
  // The verb alone does not ask for one licence.
  for (const verb of ['establish', 'construct', 'operate'])
    assert.match(ask(`What does it cost to ${verb} a filling station?`).title, /no total/, verb);
});

test('what needs a quote has no amount', () => {
  const response = ask('How much is a tanker truck?');
  assert.match(response.title, /no amount, because it needs a quote$/);
  assert.doesNotMatch(JSON.stringify(response), /₦|US\$/);
});

test('no fee is not the same as an unknown fee', () => {
  assert.match(ask('Is NOGIC JQS free?').title, /: no fee$/);
  assert.equal(ask('How much is a licence for a refinery?').kind, 'not_covered');
});

test('every fee of the routes has a line, and one row only one', () => {
  const lines = linesOf(realContext.data).filter(({ fee: own }) => own);
  assert.ok(lines.length > 50);
  const names = distinct(lines).map(({ fee: own }) => `${own?.name.table}/${own?.name.row}`);
  assert.equal(new Set(names).size, names.length);
  assert.equal(perText('annum'), ' a year');
  assert.equal(perText(undefined), '');
  assert.match(
    perText('additional 20,000 litres or part thereof'),
    /^ for each additional .* part of it$/,
  );
});
