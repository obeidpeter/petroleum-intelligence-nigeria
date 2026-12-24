// Questions as people write them in messages: something said first, the everyday names of the
// figures, and a claim that they heard.
import test from 'node:test';
import { checkReplies } from '../../fixtures/whole.ts';

test('a sentence before the question is left aside, and the reply says so', () => {
  checkReplies(`
    I am writing about the environment. How much gas was flared in 2024? => answer: {gas-flared 2024} | ~was not read
    diesel is hard to find here. how many days of diesel are in stock? => answer: {diesel-stock-days 2026-11} | ~was not read
    The seller was rude. where can i complain about a filling station => answer|not_covered: !₦
  `);
});

test('a sentence that may say which figure is meant is not left aside', () => {
  checkReplies(`
    We are Shell. How much oil was produced in June 2026? => not_covered
    I live in Ghana. What was oil production in June 2026? => not_covered
    Not July. What was oil production? => not_covered
    I have 3 wells. How much oil was produced in June 2026? => not_covered
    The refinery in Warri is old. What does it produce? => not_covered
  `);
});

test('the figures have everyday names', () => {
  checkReplies(`
    how much diesel do nigerians use => answer: {diesel-consumption 2026-11}
    petrol used in october 2026 => answer: {petrol-consumption 2026-10}
    how many days of diesel do we have left => answer: {diesel-stock-days 2026-11}
    how much gas do we burn => answer: {gas-flared 2026-08}
    how much was oil sold for in 2021 => answer: {price-crude 2021}
    how much gas do power plants use => answer: {gas-to-power 2026-11}
    you sabi oil price for march 2025 => answer: {price-crude 2025-03}
    how many days are left to register for the round => answer: !stock
  `);
});

test('a place that is being restored counts as shut, and the title says both', () => {
  checkReplies(`
    which refineries are closed now? => answer: not running or being restored | ~Port Harcourt | ~Warri | ~Kaduna | ~Duport | !Dangote
    are all nnpc refineries down => answer: 3 of the 3
    are all refineries in nigeria working => answer: recorded as operating
    is kaduna refinery closed => answer: not running
  `);
});

test('why a year differs from another is refused with the two averages', () => {
  checkReplies(`
    Why did oil production rise from 2024 to 2025? => not_covered: no reason for it | ~The average was
    Why was gas flaring lower in 2024 than in 2025? => not_covered: ~The average was
  `);
});
