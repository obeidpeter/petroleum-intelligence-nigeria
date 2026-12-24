// The table of everyday questions: every row finds its sentence in the records, and questions in
// other words than those of the table reach it. What only comes near to a row is not answered by it.
import assert from 'node:assert/strict';
import test from 'node:test';
import { sentencesFor, sourceOf } from '../../../src/assistant/intents/known/index.ts';
import { known } from '../../../src/assistant/intents/known/table.ts';
import { trace } from '../../../src/assistant/pipeline.ts';
import { realContext } from '../../fixtures/assistant.ts';
import { checkReplies } from '../../fixtures/whole.ts';

test('every row finds all of its sentences in the records', () => {
  for (const row of known) {
    const source = sourceOf(row.at, realContext);
    assert.ok(source, row.at);
    // When a sentence changes, the row has to be read again.
    assert.equal(sentencesFor(row, source).length, row.says.length, `${row.at}: ${row.says[0]}`);
    assert.ok(
      source.parts.some(({ cites }) => cites.length),
      row.at,
    );
  }
});

test('a first line of the table has no figure, because figures come from the records', () => {
  for (const { title = '', at } of known) assert.doesNotMatch(title, /\d|₦|%/, `${at}: ${title}`);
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
    Which refineries will the rehabilitation partnership repair? => answer|not_covered: !Kaduna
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
