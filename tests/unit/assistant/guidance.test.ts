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

test('a reason not to start is never told as a fact', () => {
  checkReplies(`
    Will the supplier show me the SON certificates? => answer|not_covered: !cannot show
    Has NMDPRA confirmed the fees for my CNG station? => answer|not_covered: !has not confirmed in writing which
    Who will name me as a lubricant distributor? => answer|not_covered: !will name you in writing
    How far is the next CNG station? => answer|not_covered: !too far
    Can I store 700 kg of gas in my shop? => answer: 700 kilograms is
  `);
});

test('a permit is not said to be unnecessary', () => {
  checkReplies(`
    Which permits does a lubricant distributor not need? => answer: names no permit that is not needed | ~only if you import
    What licences are not required for a CNG station? => answer: names no permit that is not needed | ~only if you do so
  `);
});

test('a period in a question is held against the one in the text', () => {
  checkReplies(`
    Is the lubricant licence valid for three years? => answer: 31 December
    Is the OGISP valid for four years? => answer: one year
    Is a MISTDO certificate valid for ten years? => answer: generally two years
  `);
});

test('the days that a regulator has are those of the right regulator', () => {
  checkReplies(`
    How long does the Commission have to decide on a development plan? => answer: ~180 days to decide
    How long does the regulator take to approve a field development plan? => answer: ~180 days to decide
    How long can the Minister take to decide on a mining lease? => answer: ~The Minister has 90 days
    NUPRC has not replied to my application for 90 days, is it granted? => answer: ~counts as approved | !The Minister has
  `);
});

test('one rule of the Act holds for every licence of NMDPRA', () => {
  checkReplies(`
    Can I transfer my LPG plant licence to my sister? => answer: granted, refused, transferred | ~written consent | !prospecting
    May I sell my CNG station licence to another company? => answer: granted, refused, transferred | ~written consent
    Can NMDPRA cancel my depot licence? => answer: granted, refused, transferred | ~revoked on grounds such as
    Can they refuse my filling station licence? => answer: granted, refused, transferred | ~A refusal comes with reasons
    Can a mining lease be transferred to another company? => answer: Selling or transferring | ~mining lease
  `);
});
