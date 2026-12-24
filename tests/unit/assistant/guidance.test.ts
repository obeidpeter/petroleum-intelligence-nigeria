import test from 'node:test';
import { amountOf } from '../../fixtures/business-answers.ts';
import { checkReplies } from '../../fixtures/whole.ts';

const fee = (row: string) => amountOf(`nmdpra-fees-2024/${row}`).value;
const naira = (amount: number) => `₦${amount.toLocaleString('en-NG')}`;

test('a fee that grows with the size is worked out for the size in the question', () => {
  // "Additional 10MT or part thereof (Above 100MT) = NGN5,000 (p.a)".
  const plant = (steps: number) =>
    naira(fee('second-16-4-t4') + fee('second-16-4-t4-processing') + steps * 5_000);
  // Two rates: the licence for the first 20,000 litres, and each further 20,000 litres or part.
  const station = (steps: number) => naira(fee('second-13-3a-t1') + steps * fee('second-13-3a-t2'));
  checkReplies(`
    licence to operate fee for a 100 tonne LPG plant => answer: ${plant(0)} a year
    How much is the licence to operate for a 101 tonne LPG plant? => answer: ${plant(1)} a year
    What does a 240 tonne LPG plant pay for its licence to operate? => answer: ${plant(14)} a year
    How much is the licence to operate for a station with two 45,000 litre tanks? => answer: ${station(4)}
    licence to operate a filling station with 66,000 litres of storage => answer: ${station(3)}
    How much is the petroleum product distribution licence for 250,000 litres? => answer: ${naira(250_000 * fee('second-21-1-t1'))}
    What does a class E-D2 lubricant distributor pay? => answer: class E-D2 | ${naira(fee('second-2-10'))}
    licence to establish a 45 tonne lpg plant => answer: plant of 10.1 to 60 tonnes
  `);
});
