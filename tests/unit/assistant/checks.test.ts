// The questions of known/checks.ts, each beside others that use the same words and ask for something
// else. Those must not get the same sentence.
import assert from 'node:assert/strict';
import test from 'node:test';
import { trace } from '../../../src/assistant/pipeline.ts';
import { realContext } from '../../fixtures/assistant.ts';
import { checkReplies, saidBy } from '../../fixtures/whole.ts';

test('what counts, what is allowed and what still holds', () => {
  checkReplies(`
    Does condensate count when they check Nigeria against its OPEC quota? => answer: Condensate is left out
    I looked at the regulator's rig file and it says 0 rigs for December 2025. Did all drilling in Nigeria stop that month?? => answer: printed as zero
    Do satellites see the same amount of gas flaring in Nigeria as what the government reports? => answer: about 7% lower
    I hear say gas don reach Abuja with the new pipeline. When e go reach Kaduna and Kano? => answer: Kaduna and Kano in 2027
    What is this floating LNG plant that NNPC announced this week, and where will it be? => answer: UTM floating LNG | ~off Akwa Ibom State
    Of the oil blocks government is offering in the 2026 bid round, how many are in the sea and how many on land? => answer: onshore with 13
    Have the companies that won blocks in the 2025 bid round got their licences yet? => answer: not yet a licence holder | ~has not confirmed
    My tanker drivers did the MISTDO safety training early 2025. Does that certificate expire or is it for life? => answer: two years
    how many kg of gas can i keep in the shop with the small gas licence, the category D one? => answer: up to 500 kilograms
    I be mechanic for Benin, I wan start to dey convert motor to CNG. Which people go give me approval and how much I go pay? => answer: NADDC
    Our petrol tanker developed a fault on the Lokoja road. Is it OK to pump the fuel into another truck right there? => answer: Never move product between trucks
    The cooking gas cylinder in my house was made in 2010. How many years is a cylinder supposed to last? => answer: 15 years
    I supply gloves, stationery and small items to oil producing companies. Which category of the NUPRC permit is that and how much per year? => answer: General covers minor supplies | ~₦6,750
    We built an app that gas distributors use to track deliveries. Do we still need a permit from NMDPRA? => answer: a listed service | ~hosted software
    we do pipe inspection with hired ultrasonic machines. will NCDMB accept hired equipment for the equipment certificate? => answer: must be owned by the applicant
    can i sell diesel to offices and estates straight from a small truck without having any station? => answer: needs a licence, permit or authorisation | ~₦50,000,000
    Is it true that oil companies must give 3% of their profit to the host communities? => answer: actually spent on operations
    If some boys spoil the oil company pipeline for our village, the money wey suppose come to our community trust go reduce? => answer: up to the cost of the repairs | ~technical or natural
    An onshore field producing 12,000 barrels a day: does the company pay 15% royalty on all of it under the new tax law? => answer: in steps | ~5% on the first 5,000
    My lecturer gave us the royalty rates from the Petroleum Industry Act 2021. Are those still the ones in force? => answer: Nigeria Tax Act removed
    We are a British company with no office in Nigeria. Can we bid for an oil block this time? => answer: registered in Nigeria or abroad | ~wholly owned Nigerian subsidiary
    Filling station for my side dey cheat for pump, I buy 10 litres e no reach. Who I fit report them to? => answer: receives complaints
    Does Nigeria keep an emergency stock of petrol for when supply breaks down? => answer: 60 days | ~Suleja
    is bunkering a crime or can somebody get a licence for it? => answer: two meanings
    One agent dey ask us for N150,000 to register our company for NOGIC JQS. Na so the official fee be? => answer: there is no fee
    My uncle said I should go to DPR to get licence for a filling station. Is DPR still there? => answer: DPR no longer exists
    how many days are left to register for the 2026 oil block bid round => answer: registration closes
    when is the yearly report of the host community trust due => answer: annual report to the trustees | !mid-year
  `);
});

test('the same words in another question', () => {
  checkReplies(`
    how much gas did satellites see in 2024 => not_covered
    were there no rigs in January 2026 => not_covered|clarify: !printed as zero
    how much gas reaches Kano => not_covered|clarify: !first gas reached Abuja
    when will petrol reach Kano => not_covered: !first gas reached
    what does the floating LNG plant cost => not_covered
    how many onshore blocks were won in the 2025 round => answer|not_covered: !Schedule B
    how much is the MISTDO training => not_covered
    does the driver's licence expire => not_covered: !two years
    how many kg can a refilling plant keep => not_covered: !500
    how much does it cost to convert my car to CNG => answer|not_covered: !needs NADDC accreditation, and
    can I pump petrol from my station tank into another tanker => answer|not_covered: !10,000,000
    how long does a 12.5 kg cylinder of cooking gas last in a family kitchen => not_covered
    which permit do i need to supply valves to a gas plant => answer|not_covered: !General covers
    can i rent an office for the NCDMB certificate => not_covered: !must be owned
    what profit do diesel truck sellers make => not_covered
    how much money did host communities get in 2025 => not_covered: !3%
    can the community sue when a pipeline bursts => not_covered: !loses its entitlement
    what royalty does a deep offshore field with 60,000 barrels a day pay => not_covered: !first 5,000
    did foreign companies win blocks in 2025 => not_covered|answer: !registered in Nigeria or abroad
    can a Ghanaian company open a filling station => not_covered: !may apply
    how big are Nigeria's oil reserves => not_covered: !60 days
    how much oil is stolen by bunkering => not_covered: !two meanings
    how much is a bunkering licence => not_covered: !two meanings
  `);
});

test('a sentence about one month answers for that month only', () => {
  const quota = (question: string) => trace(question, realContext).response;
  for (const question of [
    'We pass our OPEC quota for November abi we no reach am?',
    'are we above our opec quota now',
    'did Nigeria reach its OPEC quota in November 2026',
  ]) {
    assert.equal(quota(question).kind, 'answer', question);
    assert.match(saidBy(quota(question)), /that month was 101% of it/, question);
  }
  for (const question of [
    'did we meet our OPEC quota in October 2026',
    'did we meet our OPEC quota in November 2025',
    'did Nigeria meet its OPEC quota in 2025',
  ])
    assert.equal(quota(question).kind, 'not_covered', question);
});
