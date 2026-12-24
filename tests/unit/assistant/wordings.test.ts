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

test('what somebody says before the question is no part of it', () => {
  checkSame(`
    journalist here, on deadline. how much gas was flared in 2025 = how much gas was flared in 2025
    now that Dangote is running, what share of our petrol still comes from abroad? = what share of petrol is imported
    Since 2021, which year was the worst for gas production? I only need the year = which year had the lowest gas production since 2021
  `);
  checkReplies(`
    now that Dangote is running, how much petrol does Dangote sell? => not_covered
    trader here. how much gas was flared by Shell in 2025 => not_covered
  `);
});

test('the best and the worst time, and the lowest that a figure has gone', () => {
  checkSame(`
    which year was the worst for our crude oil production = which year had the lowest crude oil production
    which month was the best for gas production in 2025 = which month had the highest gas production in 2025
    what is the lowest price our bonny light has dropped to since 2006 = lowest bonny light price since 2006
    what is the highest our gas production has reached since 2022 = highest gas production since 2022
    gas exports crashed in one month in 2025 and then jumped back. which month was it and how bad? = which month had the lowest gas exports in 2025
    average price of a barrel of Nigerian crude in 2025, and is 2026 looking better? = average price of bonny light in 2025 and 2026
    is oil output for 2025 higher than for 2024? by how much = is oil output for 2025 higher than for 2024
    has gas flaring come down since 2021? compare it with 2025 = has gas flaring come down from 2021 to 2025
  `);
  // Whether much flaring is good or bad is not for the assistant to say.
  checkReplies(`
    which year was the best for gas flaring => clarify|not_covered
    has gas flaring come down since 2021 and in 2025 => not_covered|clarify
  `);
});

test('gas by who gets it, and by where it comes from', () => {
  checkSame(`
    which gets more gas, power plants or industry = which is higher, gas to power or gas to industry
    do power stations get more gas than factories? = which is higher, gas to power or gas to industry
    between power plants, factories and commercial businesses, who gets the most gas every day = gas to power, gas to industry and gas to commercial
    For 2025, which gas plenty pass: the one wey dey come out with crude oil or the one from gas-only wells? = For 2025, which is more, associated gas or non-associated gas
    was less than 8% of the gas flared in August 2026 = was gas flared as a share of gross gas less than 8 percent in August 2026
  `);
});

test('fuel, rigs, licences and fees in everyday words', () => {
  checkSame(`
    how many litres of jet fuel are used in nigeria daily = aviation fuel consumption
    If petrol stops coming in today, how many days would what the country has in store last? = how many days of petrol are in stock
    How much cooking gas does Nigeria get in a day and how much of that is imported? = how much cooking gas is supplied a day and how much is imported
    How many rigs dey drill for Naija now, and e better pass last year? = how many active rigs now, and is it more than last year
    how many oil licences and leases will run out in 2027? = how many licences and leases expire in 2027
    cost to register a company at CAC with 10 million naira share capital, for oil servicing = how much is cac registration for 10 million share capital
  `);
});

test('what a question names beside its subject', () => {
  checkReplies(`
    which of the small modular refineries are actually working at the moment => answer: of the 6 refineries
    What plants are in Kogi State? I am from Lokoja and want to know what is around us => answer: in Kogi
    when will they announce who won the blocks in the 2026 licensing round? => answer: No winners yet
    I want to start a small workshop that repairs pumps for oil companies. What should I budget? => answer: to start
    how much is the workshop for an equipment maintenance business => answer: shared workshop
    we may file the estimated tax return five days after the deadline. what will the penalty be? => answer: ~₦18,000,000 | ~28 February 2027
    For the lubricants licence, what is the difference between class E-D1 and E-D4? => answer: does not say what separates
    How much does class E-D1 cost for lubricants => answer: ₦250,000
  `);
});

test('now, by the day, and out of the ground', () => {
  checkSame(`
    how much gas does nigeria have coming out per day = how much gas is produced a day
    how much gas we pump daily = how much gas is produced a day
    how much oil do we have coming out of the ground daily = how much oil is produced a day
    How much petrol do we import these days? = How much petrol do we import now?
    Who runs the Bonny terminal these days? = Who runs the Bonny terminal?
  `);
  checkReplies(`
    Which of these days is a deadline? => not_covered
  `);
});

test('a rule for one branch of the trade, or for an emergency, is not given to another', () => {
  checkReplies(`
    How much does an oil producer pay in fines for every thousand cubic feet of gas it burns off at the field? => answer: No rate is given here for oil and gas fields | !0.50
    What is the fine for gas that is burnt off at an oil field, per thousand cubic feet? => answer: No rate is given here for oil and gas fields | !0.50
    An oil company wants to drill on my family's land. Can they just come in, or must they pay us first? => not_covered: !emergency services
    oil from the pipeline has entered our farm => not_covered: emergency services
    Who runs the Bonny terminal these days, is it still Shell? => answer: ~Renaissance Africa Energy
    who runs shell nigeria => not_covered: who holds an office
  `);
});

test('the latest month that several figures have in common', () => {
  checkSame(`
    Give me oil and gross gas for the latest month for which both are available. = oil and gross gas in August 2026
    latest month with both oil and gross gas = oil and gross gas in August 2026
    what is the latest month with figures for both oil and gas flared = oil and gas flared in August 2026
    oil, gross gas and rigs for the last month where all have a figure = oil, gross gas and rigs in March 2026
  `);
  checkReplies(`
    latest oil and gross gas => answer: November 2026 | August 2026
    What was crude oil in the latest month for which both are available? => not_covered
  `);
});

test('a briefing, a note and an overview are the figure itself', () => {
  checkSame(`
    Give me a briefing on crude oil production = crude oil production
    a short note on crude oil production = crude oil production
    an overview of gas flaring in 2025 = gas flaring in 2025
  `);
});
