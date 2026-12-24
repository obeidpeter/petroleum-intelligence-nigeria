// The table of everyday questions: every row finds its sentence in the records, and questions in
// other words than those of the table reach it. What only comes near to a row is not answered by it.
import assert from 'node:assert/strict';
import test from 'node:test';
import { aboutSite } from '../../../src/assistant/intents/about/table.ts';
import { checks } from '../../../src/assistant/intents/checks/table.ts';
import { known } from '../../../src/assistant/intents/known/table.ts';
import { sentencesFor, sourceOf } from '../../../src/assistant/intents/rows.ts';
import { trace } from '../../../src/assistant/pipeline.ts';
import { realContext } from '../../fixtures/assistant.ts';
import { checkReplies } from '../../fixtures/whole.ts';

const rows = [...known, ...checks, ...aboutSite];

test('every row finds all of its sentences in the records', () => {
  for (const row of rows) {
    const source = sourceOf(row.at, realContext);
    assert.ok(source, row.at);
    // When a sentence changes, the row has to be read again.
    assert.equal(sentencesFor(row, source).length, row.says.length, `${row.at}: ${row.says[0]}`);
    // What the site says about itself stands in no document.
    assert.ok(
      row.at.startsWith('guide/about-') || source.parts.some(({ cites }) => cites.length),
      row.at,
    );
  }
});

test('a first line of the table has no figure, because figures come from the records', () => {
  for (const { title = '', at } of rows) assert.doesNotMatch(title, /\d|₦|%/, `${at}: ${title}`);
});

test('the rules of the licensing round are found in everyday words', () => {
  checkReplies(`
    What is the most blocks that one bidder can take? => answer: no more than two blocks
    How much rent will I pay on a block from the round? => answer: no rent amount
    Must the bid guarantee stay valid for long? How many days? => answer|not_covered: !90 days
    how long must a bid guarantee be valid => answer: 180
    What is the minimum stake of an operator in a consortium? => answer: ~30%
    How many bidders may one technical partner back? => answer: two applicants at most | ~at three
    can a technical partner support three applicants => answer: two applicants at most
  `);
});

test('silence of a regulator is explained by the rule of the Act', () => {
  checkReplies(`
    NMDPRA never replied to my application, is it approved now? => answer: ~90 days
    the regulator is ignoring my licence application, what does the law say => answer: ~90 days
  `);
});

test('rules for stations are found in everyday words', () => {
  checkReplies(`
    Can I begin to build my station before the licence to construct? => answer: No
    fine for a station that hires a contractor without accreditation => answer: ₦15,000,000
    Must a pump attendant be over 18? => answer: ~18
    How old can a steel gas bottle get? => answer: 15 years
    Does a permit from NMDPRA last for two years? => answer: ~one year
    is my permit valid for 5 years => answer: one year
    Is a gas filling plant the same licence as a small cylinder shop? => answer: No. | separate
    does a gas shop need a different licence from a refilling plant => answer: separate | !No.
  `);
});

test('how long a licence lasts is told by a sentence about that licence', () => {
  checkReplies(`
    how long is a refinery licence valid => answer: ends on 31 December
    when does the permit for a jetty expire => answer: ends on 31 December
    We own a depot. How long is the licence good for? => answer: ends on 31 December
    how long does a payment to NUPRC for a permit stay valid => answer: 12 months
    how long does the NMDPRA service permit last => answer: one year
    how long does a mining lease last => answer: ~20 years
    how long does a marginal field licence last => not_covered
    how long does it take to get a depot licence => not_covered
    how long is a depot licence to construct valid => not_covered
    how often must I renew my licence => answer: A licence of NMDPRA ends on 31 December
    could I sell my depot licence => answer: prior written consent
    how can we transfer our permit => answer: prior written consent
    can I sell gas without a permit => answer|not_covered: !prior written consent
  `);
});

test('what stands in one sentence of a fee note is found', () => {
  checkReplies(`
    What does NMDPRA take for a site audit? => answer|not_covered: ~₦40,000
    fee for enlarging a cooking gas plant => answer: ₦150,000
    How much does accreditation of a test laboratory cost? => answer: ₦500,000 | ₦250,000
  `);
});

test('what a record says of others is not told of itself', () => {
  checkReplies(`
    Does the NNPC partnership of December also cover Kaduna? => answer: No. | Warri and Port Harcourt
    Which refineries will the rehabilitation partnership repair? => not_covered: ~only the refineries at Warri and Port Harcourt
    Is Port Harcourt refinery included in the partnership? => answer: a partnership for its rehabilitation
  `);
});

test('another year, place, company or number makes it another question', () => {
  const near = [
    'How many blocks did Shell bid for in 2025?',
    'How much rent does a filling station in Kano pay?',
    'How many blocks were offered in 2019?',
    'What is the minimum stake of Seplat in OML 40?',
    'How old is the Kaduna refinery?',
    'How long does petrol last in a cylinder?',
    'How many days of petrol stock are there?',
    'How much oil do we produce in 180 days?',
    'crude oil production in the last 90 days',
    'what is the average price of oil over two years',
  ];
  const taken = near.filter((question) => {
    const { candidates } = trace(question, realContext);
    return candidates.some(({ name }) => name === 'known');
  });
  assert.deepEqual(taken, []);
});

test('the Act has a day on which it began, and none on which it was signed', () => {
  checkReplies(`
    when was the PIA enacted => answer: The Act began on 16 August 2021
    what year was the Petroleum Industry Act passed => answer: does not say when
    which president signed the Petroleum Industry Act => not_covered: no history
    when did NNPC sign the memorandum on the stocks => answer|not_covered: !does not say when the Petroleum
  `);
});

test('duties, permits and fees are found in everyday words', () => {
  checkReplies(`
    We missed yesterday’s closing date for the 2026 bid round because our bank was slow. Will NUPRC still take our application? => answer: rejected | ~whatever the reason
    Our registration form for the licensing round goes in tomorrow, but the bank says the fee will only reach NUPRC on Monday. Are we fine? => answer: closing day | ~invalid
    Our company is new and has never drilled a well, but our managers have eight years in exploration and production. Can we prequalify for shallow water? => answer: management team | ~at least five years
    how much money must we prove we have to qualify for an onshore block => answer: do not agree
    We want to sell 30% of our prospecting licence to another company. Whose approval do we need? => answer: The Minister | ~recommendation
    Some boys in our town broke a flow line. Can the company hold back our community’s money because of it? => answer: repair cost | ~entitlement
    oil company dey our village since. wetin the law say dem suppose give the community every year => answer: 3%
    Do pump attendants need a safety training certificate? => answer: Yes. | MISTDO
    Can my son, who is 16, help out at the forecourt during the holidays? => answer: No. | ~under 18
    one filling station for my street dey adjust their meter, 10 litres no dey reach 10 litres. who i go report them to => answer: NMDPRA | ₦250,000
    There was a fire at our gas plant this afternoon. Whom do we have to tell and by when? => answer: NMDPRA within 24 hours
    Somebody has stolen our customer list. How fast do we have to report it, and to whom? => answer: Data Protection Commission | ~72 hours
    We want to bring in engine oil from Dubai. What must be ready before the goods are shipped? => answer: import licence | ~US$1,000
    An oil company took 1% off our invoice and wrote NCDF beside it. Is that normal? => answer: Nigerian Content Development Fund
    Our data protection audit return was due yesterday and nobody filed it. What does it cost us to be late? => answer: half as much again
    My father has an old DPR licence. Does DPR still exist? => answer: DPR no longer exists | ~stayed valid
    We sold a bulk cargo of diesel on 10 December. By what day must NMDPRA have the details? => answer: 14 days
    can I put my old cooking gas cylinder in the car and fill it with CNG? => answer: No.
    Can we rent the test equipment and still get the Nigerian content equipment certificate? => answer: owned by the applicant
    My workshop would serve oil fields and also fuel depots. Will one service permit do for both? => answer: Two permits
    My service company turns over ₦80 million a year. Do we pay companies income tax? => answer: small company pays none | ~₦100,000,000
    Is the gas in my kitchen cylinder LPG or LNG? What is the difference between them? => answer: LPG
    Can a licensed dealer do the selling while I only bring the customers, instead of opening my own gas shop? => answer: licensed partner stays the seller
    The year on my gas cylinder is 2010. Can it still be filled? => answer: ~15 years
  `);
});

test('questions about the site itself are found in everyday words', () => {
  checkReplies(`
    One of the fees on your site looks wrong to me. Who do I write to? => answer: cannot take reports
    How should I reference your oil production table in my dissertation? => answer: Name the publisher
    Who made the state boundaries on your map, and must I give credit if I reuse them? => answer: credit
    May I copy your gas production figures into a newsletter that I sell? => answer: publisher’s own terms
    There is a fuel depot behind our street that your map does not show. Is it operating illegally? => answer: not a full list
    Do you search the internet when I ask you something? => answer: does not search the web
    abeg na human being dey reply me here or na machine => answer: a program and not a person
    una be government website or na private people get am => answer: independent
    What do you do to make sure the numbers are copied correctly? => answer: publisher’s own file
    Why don’t you publish a count of oil spills? => answer: NOSDRA has not agreed
    For the average oil output of a year, do you just add up the months and divide by how many there are? => answer: weighted by days
  `);
});

test('what only sounds like one of these duties gets another reply', () => {
  checkReplies(`
    What is the status of the Port Harcourt refinery? => answer: Port Harcourt Refining Company
    How much is the fine for each thousand cubic feet of gas flared? => answer: No rate is given here | !US$
    what is the penalty for flaring without a permit at a gas plant => answer: gas plants | ~US$0.50 to US$1.50
    penalty for venting without a permit => answer: ~US$1,000,000
    how much did companies pay in flaring penalties in 2025 => not_covered: !US$0.50
    who receives the gas flaring penalty => answer|not_covered: ~Federation Account
    cooking gas shop: do i need fire training and how much => not_covered
    Who regulates crude oil export terminals? => answer: NMDPRA licenses crude oil export terminals, and NUPRC
    Give me a list of all companies that hold oil mining leases. => not_covered: holds or operates
    Which regulator approves a filling station? => answer: NMDPRA licenses
    When is the data protection audit return due? => answer: 31 March
    How much is a data protection audit return? => answer: !half as much again
    How much does an import licence for lubricants cost? => answer: US$1,000
    How much was stolen from pipelines in 2025? => not_covered
    Was there a fire at the Port Harcourt refinery? => not_covered: !24 hours
    What fire certificate does a gas plant need? => answer: !within 24 hours
    How long does the Minister have to approve a transfer of a mining lease? => answer: 60 working days
    Is NNPC a private company? => answer: The Government owns
    How many CNG cylinders fit in a car? => not_covered: !No. A cylinder
    What is the difference between LPG and LNG? => answer: LPG and LNG
    Is a robot allowed to inspect tanks? => not_covered
    Can I copy the design of another filling station? => not_covered: !own terms
    What is the average oil production in 2025? => answer: {combined 2025}
    How are oil figures checked by NUPRC? => not_covered: !service permit
    What is the turnover of NNPC? => not_covered
    How many days of stock did petrol have last month? => answer: {petrol-stock-days latest}
    Can I search the internet for permits? => not_covered
  `);
});
