// Fees that follow from the size or the sum in a question. Every expected amount is worked out here
// from the rows of data/fees/, and the rates in sentences are read from the records.
import assert from 'node:assert/strict';
import test from 'node:test';
import { rates } from '../../../src/assistant/intents/worked/rates.ts';
import { realContext } from '../../fixtures/assistant.ts';
import { amountOf } from '../../fixtures/business-answers.ts';
import { checkReplies } from '../../fixtures/whole.ts';

const { data } = realContext;
const fee = (row: string, table = 'nmdpra-fees-2024') => amountOf(`${table}/${row}`).value;
const naira = (amount: number) => `₦${amount.toLocaleString('en-NG')}`;
const dollars = (amount: number) => `US$${amount.toLocaleString('en-NG')}`;
/** The first number after some words in the text of a record. */
const numberAfter = (words: RegExp, record: unknown) =>
  Number(
    new RegExp(`${words.source}([\\d,]+)`).exec(JSON.stringify(record))?.[1]?.replaceAll(',', ''),
  );
const first = fee('second-13-3a-t1');

test('the licence of a station costs its first 20,000 litres and each further step', () => {
  const station = (steps: number) => naira(first + steps * fee('second-13-3a-t2'));
  checkReplies(`
    fee for a 35,000 litre petrol station => answer: ${station(1)}
    station with 120000 litres, what is the fee => answer: ${station(5)}
    how much I go pay NMDPRA for 90000 litres filling station => answer: ${station(4)}
    what do we pay for a 15,000 litres fuel station => answer: ${station(0)}
    What is the fee for a station that holds 61,000 litres? => answer: ${station(3)}
  `);
});

test('the renewal of a station costs less for each further step', () => {
  const station = data.routes.find(({ id }) => id === 'filling-station');
  const step = numberAfter(/On renewal the further steps cost ₦/, station);
  const renewal = (steps: number) => naira(first + steps * step);
  checkReplies(`
    What will renewing cost for a petrol station with 60,000 litres? => answer: ${renewal(2)}
    renewal of a 130,000 litres filling station, how much => answer: ${renewal(6)}
    fuel station licence renewal fee, 15,000 litres => answer: ${renewal(0)}
    When must I renew the licence of my 60,000 litre station? => answer|not_covered: !${renewal(2)}
  `);
});

test('a rate for each litre or kilogram is multiplied', () => {
  checkReplies(`
    What is the distribution licence fee for 8,000 kg of LPG? => answer: ${naira(8_000 * fee('second-21-1-t2'))}
    distribution licence for 60,000 litres of diesel, how much => answer: ${naira(60_000 * fee('second-21-1-t1'))}
    What does the distribution licence cost for 12 tonnes of cooking gas? => answer: ${naira(12_000 * fee('second-21-1-t2'))}
    operating licence fee for an oil blending plant of 3 million litres a year => answer: ${dollars(1200 * fee('second-2-3'))} | ${naira(fee('second-2-3-processing'))}
  `);
});

test('an LPG plant pays for each year', () => {
  const plant = (band: number, years: number) =>
    naira(years * (fee(`second-16-4-t${band}`) + fee(`second-16-4-t${band}-processing`)));
  checkReplies(`
    What do I pay to run an 8 tonne gas plant for two years? => answer: ${plant(2, 2)}
    licence to operate a 50 tonne LPG plant for four years, total cost => answer: ${plant(3, 4)}
    How much is the operating licence of a 90 tonne cooking gas plant over two years? => answer: ${plant(4, 2)}
  `);
});

test('a share capital, a sale and a bonus are worked out in the units of the question', () => {
  const million = fee('company-4-small', 'cac-fees-2025');
  checkReplies(`
    How much to incorporate a company with N4m share capital? => answer: ${naira(4 * million)}
    incorporation fee, share capital N1.2 million => answer: ${naira(2 * million)}
    Someone sells me a petrol station for N45m. What is the transfer fee? => answer: ${naira(2_250_000)}
    fee to transfer the licence of a station worth ₦6,000,000 => answer: ${naira(500_000)} | ~less than the lowest fee
    transfer of a depot licence, sold for N45m, fee => answer|not_covered: !${naira(2_250_000)}
    bid guarantee with a signature bonus of $6.5 million => answer: ${dollars(325_000)}
    My bid guarantee is $325,000. What is the bonus? => not_covered|answer: !${dollars(16_250)}
  `);
});

test('the level of data protection follows from the number of people', () => {
  const level = (id: string) => naira(fee(id, 'ndpc-registration-2024'));
  checkReplies(`
    data protection registration fee for 9,000 clients => answer: ${level('ultra-high-level')}
    What do I pay the NDPC with 1,500 customers? => answer: ${level('extra-high-level')} | ${level('ultra-high-level')} for any oil and gas company
    data protection fee, we keep records of 400 people => answer: ${level('ordinary-high-level')}
    data protection fee for 90 customers => answer: no fee set
  `);
});

test('the study that a station needs follows from its size', () => {
  checkReplies(`
    environmental study fee for a station with 300,000 litres => answer: management plan | ${naira(fee('fourth-2-8'))}
    environmental management plan for a filling station of 100,000 litres, cost => answer: site assessment | ${naira(fee('fourth-2-6'))}
  `);
});

test('more bids cost more, and one company has a limit', () => {
  const guide = data.guide.find(({ id }) => id === 'licensing-round-fees');
  const bid = numberAfter(/bid application fee is US\$/, guide);
  checkReplies(`
    What are the application fees for two bids? => answer: ${dollars(2 * bid)}
    How much does it cost to bid for four blocks? => answer: ${dollars(4 * bid)} | no more than two blocks
  `);
});

test('a permit is that of the regulator in the question, with everything that is paid', () => {
  const total = (regulator: string, category: string) =>
    naira(
      fee(`${category}-category-fee`, `${regulator}-service-permits`) +
        fee(`${category}-category-service-charge`, `${regulator}-service-permits`),
    );
  checkReplies(`
    total I must pay NMDPRA for the specialised permit => answer: together ${total('nmdpra', 'specialized')}
    NUPRC general permit, how much altogether => answer: ${total('nuprc', 'general')} | !together ${total('nmdpra', 'general')}
    Is the major permit cheaper at NMDPRA or at NUPRC? => answer: ${total('nmdpra', 'major')} | ${total('nuprc', 'major')}
  `);
});

test('a sum in a yes or no question is compared with the fee', () => {
  checkReplies(`
    Is the licence to construct a filling station ₦200,000? => answer: Yes. | ${naira(fee('second-13-2'))}
    Does the licence to establish a filling station cost N250,000? => answer: No. | ${naira(fee('second-13-1'))}
    Is it true that a class E-D3 lubricant distributor pays ₦150,000? => answer: Yes.
  `);
});

test('every rate has words of its own and reads all its figures from the data', () => {
  const nothing = { ...data, routes: [], fees: [], guide: [] };
  for (const { ask, size, work } of rates) {
    assert.ok(ask.length > 1, ask.join());
    // Without the records there is no fee.
    assert.equal(work({ value: 30_000, unit: size, years: 2 }, nothing), undefined, ask.join());
  }
});
