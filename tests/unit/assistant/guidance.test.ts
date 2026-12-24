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
    Can I transfer my LPG plant licence to my sister? => answer: prior written consent | ~granted, refused, transferred | !prospecting
    May I sell my CNG station licence to another company? => answer: granted, refused, transferred | ~written consent
    Can NMDPRA cancel my depot licence? => answer: granted, refused, transferred | ~revoked on grounds such as
    Can they refuse my filling station licence? => answer: granted, refused, transferred | ~A refusal comes with reasons
    Can a mining lease be transferred to another company? => answer: ~prior written consent | ~mining lease
  `);
});

test('a fee is counted for the number of things in the question', () => {
  const tanks = (count: number) => naira(count * fee('second-13-7'));
  checkReplies(`
    calibrate five tanks at a petrol station fee => answer: 5 tanks: ${tanks(5)}
    What does calibration of two underground tanks at a fuel station cost? => answer: ${tanks(2)}
    truck calibration for 3 tankers how much => answer: 3 trucks: ${naira(3 * fee('third-8'))}
    operating licence fee of a blending plant making 1 million litres a year => answer: US$${400 * fee('second-2-3')}
    third party blending approval for 200,000 litres fee => answer: ${naira(200_000 * fee('second-2-4-t1'))} | ~${fee('second-2-4-t1-processing')}
    third party blending approval for 700,000 litres fee => answer: 500,000 litres or less | !₦700,000
    I hold 650 kg of gas in my shop, how much is the Category D licence? => answer: 650 kilograms is above the limit of 500
  `);
});

test('a sentence of a business route is found by words that no fee or permit is named by', () => {
  checkReplies(`
    How much does it cost to modify a filling station? => answer: ₦300,000 to modify
    How much is it to rebrand my petrol station? => answer: ₦100,000 to rebrand
    Can an agent apply for the equipment certificate for us? => answer: must apply itself
    How often must a gas cylinder be tested? => answer: ~every five years
    How much does a MISTDO course cost? => answer: centre sets the course fee | !penalty
    What is the fine for short measure on a fuel pump? => answer: ₦250,000 for each nozzle
  `);
});

test('what stands near the words of a question is no answer to it', () => {
  checkReplies(`
    How many vehicles must I count before I open a station? => not_covered
    How long must a trailer driver rest? => not_covered
    what time does the filling station close => not_covered
    what time does nmdpra open => not_covered
    how long does diesel last in a generator => not_covered
  `);
});

test('what a block costs is the bonus, and what a bid costs is its fee', () => {
  checkReplies(`
    how much is one oil block => answer: ~between US$3 million and US$7 million
    how much does it cost to buy an oil block => answer: ~between US$3 million and US$7 million
    What will it cost to submit three bids? => answer: ~US$25,000 for each bid
    fee to enter the 2026 bid round => answer: ~US$10,000
  `);
});

test('a sentence of the guides that says all of the question goes before a refusal', () => {
  checkReplies(`
    How much more do commercial buyers pay for gas than the power sector? => answer: ~US$0.50 per MMBtu
    minimum committed funding for a deep offshore block => answer: ~US$200 million
    Do foreigners get intermediate jobs in the oil industry? => answer: ~for Nigerians only
    What happens to an OPL whose holder did not convert it? => answer: ~earlier terms
    is there a loan fund for shallow water blocks => not_covered: no lenders
    what does petrol cost at a new filling station => not_covered: no retail fuel prices
    how much is gas for power plants => not_covered
  `);
});

test('the guides are asked in other words than they use', () => {
  checkReplies(`
    How large may a prospecting licence be in deep offshore? => answer: ~1,000 in deep offshore
    How many applicants may one technical partner support? => answer: ~no more than two
    What does anti-competitive conduct cost a company? => answer: ~5% of its turnover
    How long before closing down a platform must the holder apply => answer: ~60 months
    does the 3% community contribution depend on capital spending => answer: ~what the company actually spent
    Do gas producers pay hydrocarbon tax on gas? => answer: ~does not apply to natural gas
    who may hold a prospecting licence => answer: ~incorporated in Nigeria
    how is the money of a host community trust split => answer: ~75%
    how long does it take to drill a well => not_covered
  `);
});

test('a number that the visitor puts forward is met with the number of the text', () => {
  checkReplies(`
    is the host community contribution 5% => answer: ~3% of what the company actually spent | !Up to 5% can go
    is a permit valid for 2 years => answer: ~one year after the date | !penalty
    is a mining lease 30 years => answer: ~up to 20 years
    is the development levy 6% => answer: ~4% on the assessable profits
    does a filling station licence last 5 years => answer: ~31 December of the year of issue
    is oil production up 5% => not_covered
  `);
});

test('silence, a refusal and an appeal have the rule of the regulator that is named', () => {
  checkReplies(`
    nmdpra never replied to my application for a gas plant => answer: ~do not start work because of its silence | !180 days
    within how many days must nmdpra decide on a permit => answer: ~The Authority | ~90 days | !Commission has
    within how many days must nuprc decide on a permit => answer: ~the Commission has 90 days
    how long will the authority take to decide => answer: ~90 days | !30 days to say
    how long does nmdpra have to answer a transfer request => answer: ~30 days to say
    Can I challenge a refusal in court => answer: ~Federal High Court
    Can I get my money back if NMDPRA refuses my licence => answer: not refunded
    what is the fine for filing the petroleum tax return late => answer: ~₦10,000,000
    how long does it take NMDPRA to issue a licence => not_covered: No figures on actual waiting times
  `);
});

test('a payment that nobody has confirmed is named with its amount, and with that doubt', () => {
  checkReplies(`
    How much is the environmental remediation fund payment for a filling station per year? => answer: US$11,680 to US$14,600 a year | not confirmed
    Are small LPG plants exempt from the remediation fund? => answer: not confirmed | ~name no exception for small sites
    does a mother station pay into the remediation fund => answer: not confirmed
    how much does it cost to open a filling station => answer: ~US$11,680 to US$14,600 a year
    how much does it cost to start a cooking gas shop => answer: ~not confirmed
    when is the remediation fund contribution due => answer: ~both 31 March and 31 December
  `);
});

test('what comes back at a renewal is about the permit in the question', () => {
  checkReplies(`
    How long is the Nigerian Content Equipment Certificate valid? => answer: two years for manufacturing | ~One year for the other | !Data protection | !This one
    how long do the permits of an oil and gas service company last => answer: ~Data protection registration, lowest level is for | !This one
  `);
});

test('questions about a business in the words of somebody who wants to start one', () => {
  checkReplies(`
    Is a delivery van included in the cost of a gas shop? => answer: LPG distribution | ~delivery fleet of your own
    Does the start-up budget for gas delivery software cover the vehicles? => answer: Gas logistics software | ~no fleet
    What is the biggest item in the start-up cost of an LPG shop? => answer: The largest cost is “Cylinders and storage equipment
    set-up cost and working capital together for an LPG outlet => answer: ₦8,000,000 to ₦25,000,000 to start | ~Both together
    How many months does the working capital for oilfield maintenance last? => answer: of working capital | ~Two months
    How do I know that enough customers will buy from my gas shop? => answer: validate demand
    Who gives a pump repair workshop its first job? => answer: pursue a first paid engagement
    I am a mechanic, which permits do I need for repairing pumps? => answer: OGISP | ~MDOGISP
    app that tracks lpg deliveries, how much to start => answer: Gas logistics software
    which licence does a small LPG retailer apply for and which office gives it => answer: Category D
    What do FRSC officers look at before a tanker is allowed to load? => not_covered
  `);
});
