// Sentences that say with their own words what the site has a name for. Each has to get the same
// reply as the plain question after the sign "=".
import test from 'node:test';
import { checkReplies, checkSame } from '../../fixtures/whole.ts';

test('what leaves and enters the country is exports and imports', () => {
  checkSame(`
    how much gas went out of the country in March 2025 = gas exports in March 2025
    gas that nigeria sold to foreign countries in May 2026 = gas exports in May 2026
    gas shipped overseas in 2023 = gas exports in 2023
    gas wey we dey send abroad for May 2026 = gas exports in May 2026
    diesel that came in from abroad in August 2026 = diesel imports in August 2026
    how much imported diesel arrived in January 2026 = diesel imports in January 2026
    diesel wey enter from outside for October = diesel imports in October
    petrol made by our own refineries in July 2026 = petrol from domestic refineries in July 2026
    diesel refined in Nigeria in August 2026 = diesel from domestic refineries in August 2026
  `);
  checkReplies(`
    crude oil that left the country in May 2026 => not_covered: ~crude oil exports
    petrol sold abroad in June 2026 => not_covered
  `);
});

test('a barrel has a price, and a record is the highest or the lowest', () => {
  checkSame(`
    what did a barrel of crude cost in June 2022 = what was the oil price in June 2022
    how much was a barrel of oil going for in May 2020 = what was the oil price in May 2020
    Bonny Light in February 2024 = Bonny Light price in February 2024
    what is the record high for crude oil production = highest crude oil production ever
    what was the all-time low for Bonny Light = lowest Bonny Light price ever
    steepest fall in crude production from one month to the next in 2024 = largest monthly fall in crude production in 2024
    compare the best and the worst gas flared in 2023 = difference between the highest and lowest gas flared in 2023
  `);
});

test('a limit is asked for in many ways, and a yes or a no comes first', () => {
  checkSame(`
    number of months in 2025 with petrol supply above 50 million litres a day = how many months in 2025 was petrol supply above 50 million litres a day
    did we touch 1.6 million barrels a day in 2024? = did oil production reach 1.6 million barrels a day in 2024?
    has gas flared ever been above 20,000 MMSCF since 2021 = was gas flared above 20,000 MMSCF since 2021
  `);
  checkReplies(`
    did Nigeria reach 1.9 million barrels a day in 2024? => answer: ~no, none of the 12 months
    did oil production ever pass 1.6 million barrels a day in 2025? => answer: ~yes, 
    was petrol supply above 30 million litres a day every month in 2025? => answer: ~yes, all 12 months
    was the oil price above $70 every month in 2025? => answer: ~no, 
    was the oil price above $70 in 2025? => answer: !yes, | !no, 
  `);
});

test('one figure against another, and the change in percent', () => {
  checkSame(`
    by how much did petrol supply beat diesel supply in May 2026 = how much higher was petrol supply than diesel supply in May 2026
    did gas exports in 2024 rise above those of 2023? = were gas exports in 2024 higher than in 2023?
    did diesel supply in October 2026 drop below that of September 2026? = was diesel supply in October 2026 lower than in September 2026?
    total gas exports 2022 to 2024, 2023 left out = total gas exports 2022 to 2024 without 2023
    how much of the gas was flared in May 2026, in percent = what percentage of the gas was flared in May 2026
    share of condensate in total liquids in 2025 = condensate as a share of total liquids in 2025
    percentage of diesel supplied by domestic refineries, May 2026 = domestic diesel as a share of diesel supply, May 2026
  `);
  checkReplies(`
    gas flared in 2024 compared with 2022 in percent => answer: ~2024 was | ~% (
    compare crude oil in May 2026 and May 2025 in percent => answer: ~% (
    crude oil May 2026 kbpd => answer: ~May 2026
    petrol supply in 2025 percent of diesel supply => answer|not_covered: ~2025
    by how much was the petrol stock figure for December 2025 revised => answer|not_covered: ~December 2025
  `);
});

test('what a quarter, a year or a month had on average', () => {
  checkReplies(`
    average gas exports per quarter in 2023 => answer: {gas-exports 2023 / 4}
    average yearly gas flared 2022 to 2025 => answer: {gas-flared 2022..2025 / 4}
    average total petrol supply per month in 2025 => answer: a month
    average crude oil by quarter in 2024 => answer: Q1 2024
    average gas exports each quarter of 2025 => answer: Q4 2025
  `);
});

test('"every month" is not answered by an average', () => {
  checkReplies(`
    was gross gas in 2025 higher than in 2024 every month? => answer: ~of 12 months
    were petrol imports in 2025 lower than in 2024 each month? => answer: ~of 5 months | ~are left out
    did condensate fall every month in 2025? => answer: ~no, up
    did gas exports exceed domestic gas sales every month in 2025? => answer: ~of 12 months, and not in August and September 2025
    was petrol supply higher than diesel supply every month in 2026? => answer: ~yes, higher than diesel supply in each
    was crude oil higher in 2025 than in the first half of 2024 every month? => not_covered
  `);
});

test('the first line answers what was asked', () => {
  checkReplies(`
    total diesel consumption in May 2026 => answer: ~in total
    was the highest month for crude oil in 2024 also the highest for condensate? => answer: No. | Highest
    diesel supply and diesel consumption in May and June 2026 respectively => answer: {diesel-supply 2026-05} | {diesel-consumption 2026-06}
    is the crude figure for October 2026 final? => answer: ~no, it is provisional | {crude 2026-10}
    is the crude figure for May 2026 provisional? => answer: ~yes, it is provisional
    is the crude figure for May 2024 final? => answer: ~not marked as provisional
    how many warm stacked rigs were there in June 2025 => not_covered: ~not split into cold and warm
    diesel from Dangote in September 2026 => not_covered: ~single refinery
  `);
});

test('a part of the whole against a limit is a share', () => {
  checkSame(`
    was the gas flared more than 7% of gross gas in August 2026 = was the flared share of gas above 7% in August 2026
    were domestic gas sales over a quarter of gross gas production in August 2026 = was the domestic share of gas above 25% in August 2026
    was domestic gas lower than 25% of gross gas in August 2026 = was the domestic share of gas below 25% in August 2026
  `);
  checkReplies(`
    Were gas exports more than half of gas production in 2025 => answer: {gas-exports 2025 / gas 2025 * 100}%, which is not above 50%
    were petrol imports at least 50% of petrol supply in October 2026 => answer: {petrol-imports 2026-10 / petrol-supply 2026-10 * 100}%, which is
    was cooking gas supply above 4,000 tonnes a day in August 2026 => answer: {lpg-supply 2026-08} thousand tonnes a day
  `);
});

test('what comes out of the ground, is burnt or has a price', () => {
  checkSame(`
    How much oil came out of the ground last month? = how much oil was produced last month?
    When was crude oil cheapest? = when was the oil price lowest?
    When was oil at its most expensive? = when was the oil price highest?
    Does Nigeria sell more gas abroad or at home? = which is higher, gas exports or domestic gas sales
    Is our cooking gas imported or made here? = what share of cooking gas supply is imported
    how much gas did Nigeria burn off in 2025 = how much gas did Nigeria flare in 2025
  `);
  checkReplies(`
    What are the prices of oil and gas? => not_covered: !{gas latest}
    oil price and gas price => answer: Bonny Light | ~Not answered here
    how much gas was sold? => clarify
    how big is the market for cooking gas? => not_covered
    was crude rising steadily from April to June 2026 => answer: Crude oil
  `);
});

test('a year before the figures begin gets no figure, and is understood', () => {
  checkReplies(`
    oil production in 1999 => not_covered: no figures for January to December 1999 | ~begin in January 2024
    Show gas production for February 1997 => not_covered: no figure for February 1997
    oil in 2005 => not_covered: no figures for 2005
    was oil ever above 2000 => not_covered: !January to December 2000
  `);
});

test('one block of the licensing round has a place and a contract', () => {
  checkReplies(`
    Is PPL 2A139 on land or at sea? => answer: PPL 2A139 | ~shallow water
    Under what contract is PPL 3019 offered? => answer: PPL 3019 | ~deep offshore | ~production sharing contracts
    who won PPL 3019 => not_covered
    licence fee for a gas shop that stores 800 kg => answer: above the limit
    How much is the Category D fee for a gas shop that keeps 300 kg => answer: ₦20,000 | ~within the limit
  `);
});
