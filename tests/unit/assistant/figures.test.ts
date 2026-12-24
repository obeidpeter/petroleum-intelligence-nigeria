// Kinds of questions about figures that are easily read as something else. Each has several, in
// different words, because what is right for one sentence says little about the next.
import test from 'node:test';
import { checkReplies } from '../../fixtures/whole.ts';

test('nothing but a price is cheap or expensive', () => {
  checkReplies(`
    cheapest month for petrol imports => not_covered: retail fuel prices
    was gas more expensive in 2025 than in 2024 => not_covered: retail fuel prices
    which month was diesel supply the costliest => not_covered: retail fuel prices
    is imported cooking gas cheaper than local cooking gas => not_covered: retail fuel prices
    in which month was crude most expensive in 2025 => answer: {max price-crude 2025} | [max price-crude 2025]
    cheapest year for oil since 2016 => answer: {price-crude 2020} | 2020
    was Bonny Light cheaper in 2016 than in 2015 => answer: yes | {price-crude 2015 - price-crude 2016}
    which month had the cheapest crude production in 2025 => not_covered|clarify
    how many rigs were the most expensive => not_covered|clarify
  `);
});

test('more flaring is worse, and more of anything else is better', () => {
  checkReplies(`
    worst month for flaring in 2023 => answer: Highest | {max gas-flared 2023} | [max gas-flared 2023]
    in which month of 2022 was gas flaring best => answer: Lowest | {min gas-flared 2022}
    worst year for gas flaring => answer: Highest | {gas-flared 2021} | 2021
    worst month for the flaring rate in 2024 => answer: Highest | {max gas-flared-share 2024}
    worst month for crude production in 2025 => answer: Lowest | {min crude 2025}
    best month for gas exports in 2024 => answer: Highest | {max gas-exports 2024}
    did gas flaring improve in 2023 => answer: Yes | {gas-flared 2022 - gas-flared 2023}
    did gas flaring get worse in 2023 => answer: No | {gas-flared 2022 - gas-flared 2023}
  `);
});

test('a year that is named twice is one year', () => {
  checkReplies(`
    total gas exports in 2023 for the year => answer: 2023 | {gas-exports 2023}
    average crude production in 2025, the entire year => answer: 2025 | {crude 2025}
    lowest petrol imports in 2025 for the full year => answer: {min petrol-imports 2025} | [min petrol-imports 2025]
    gas production all year in 2021 => answer: 2021 | {gas 2021}
    domestic gas sales for the whole year 2024 => answer: 2024 | {domestic 2024}
    crude production this year for the whole year => answer: 2026 | {crude 2026}
    compare gas flared in 2022 and 2023 for the full year => answer: 2022 and 2023
  `);
});

test('no figure for a single day', () => {
  checkReplies(`
    lowest daily crude production in May 2026 => not_covered: no figures for single days | ~{crude 2026-05}
    what was the peak day for petrol supply in November 2026 => not_covered
    highest daily gas production in 2025 => answer|not_covered: ~single days
    highest crude production per day in 2024 => answer: {max crude 2024} | ~single days
    daily petrol supply in October 2026 => answer: {petrol-supply 2026-10}
  `);
});

test('a change year on year is that against the same month a year before', () => {
  checkReplies(`
    largest year on year rise in gas flared in 2024 => answer: on the same month a year before
    biggest yoy fall in crude production => answer: year before | {crude 2025-02 - crude 2026-02}
    steepest year-on-year increase in gas production in 2023 => answer: year before
    biggest rise in crude production in 2025 => answer: on the month before
  `);
});

test('nothing is exported to Nigeria, or imported from it', () => {
  checkReplies(`
    petrol imports from nigeria in may 2026 => not_covered|clarify
    how much gas does nigeria export to nigeria => not_covered|clarify
    cooking gas imports from our country => not_covered|clarify
    petrol imported into nigeria in may 2026 => answer: {petrol-imports 2026-05}
    how much gas was exported from nigeria in 2024 => answer: {gas-exports 2024}
  `);
});

test('one figure minus another keeps its sign', () => {
  checkReplies(`
    diesel supply minus diesel consumption in May 2026 => answer: {diesel-supply 2026-05 - diesel-consumption 2026-05}
    petrol supply minus consumption in October 2025 => answer: {petrol-supply 2025-10 - petrol-consumption 2025-10}
    petrol consumption minus petrol supply in January 2026 => answer: {petrol-consumption 2026-01 - petrol-supply 2026-01} | ~{petrol-supply 2026-01 - petrol-consumption 2026-01} million litres a day lower
    gas production minus gas exports in 2024 => answer: {gas 2024 - gas-exports 2024}
  `);
});

test('the growth of several figures in a year is that on the year before', () => {
  checkReplies(`
    crude and gas production growth in 2025 => answer: 2024 to 2025 | up {crude 2025 - crude 2024} | up {gas 2025 - gas 2024}
    how much did gas exports and gas flared change in 2023 => answer: 2022 to 2023 | {gas-exports 2022 - gas-exports 2023} | {gas-flared 2022 - gas-flared 2023}
    how did crude and gas production change from January to June 2026 => answer: January 2026 to June 2026
  `);
});

test('one figure in the month in which another one was highest or lowest', () => {
  checkReplies(`
    crude production in the month with the lowest oil price in 2025 => answer: [min price-crude 2025] | {crude 2025-12}
    what were gas exports when gas production was highest in 2024 => answer: [max gas 2024]
    in the month of the highest petrol imports in 2026, what was petrol consumption => answer: [max petrol-imports 2026]
    how much gas was flared in the same month that gas production was lowest in 2022 => answer: [min gas 2022]
    crude production in the month with the most active rigs in 2025 => answer: {crude 2025-06} | {crude 2025-07}
    was crude production higher in june 2026 than in the month with the highest oil price in 2026 => not_covered
    in which month were gas exports and gas flared highest in 2024 => answer: [max gas-exports 2024] | [max gas-flared 2024]
    when were gas exports and domestic gas lowest in 2023 => answer: [min gas-exports 2023] | [min domestic 2023]
  `);
});

test('a figure that nobody publishes is refused by its name, whatever shares its month', () => {
  checkReplies(`
    Bonny Light sales volume in March 2026 => not_covered: This site has no figure for | !{price-crude 2026-03}
    Bonny Light output in 2025 => not_covered: This site has no figure for
    petrol exports in 2026 => not_covered: This site has no figure for "petrol exports"
    kerosene supply in May 2026 => not_covered: This site has no figure for "kerosene supply"
    diesel production in March 2026 => not_covered: This site has no figure for "diesel production"
    Bonny Light price in March 2026 => answer: {price-crude 2026-03}
    crude oil production in July 2026 for the royalty return => not_covered|answer
  `);
});

test('one name that limits another is a figure of its own, which nobody publishes', () => {
  checkReplies(`
    associated gas exported in 2024 => not_covered: no figure for "associated gas exported" | ~{gas-exports 2024}
    non-associated gas flared in March 2026 => not_covered
    domestic gas exported in 2023 => not_covered: no figure for "domestic gas exported"
    imported diesel stock in May 2026 => not_covered: no figure for "imported diesel stock"
    how much of the non-associated gas was exported in 2024 => not_covered: no figure for
    domestic diesel consumption in May 2026 => answer: {diesel-consumption 2026-05}
    associated gas and gas flared in March 2026 => answer: {gas-associated 2026-03} | {gas-flared 2026-03}
    associated gas compared with gas exported in March 2026 => answer: {gas-associated 2026-03 - gas-exports 2026-03}
  `);
});

test('the average of years and quarters is worked out from whole ones', () => {
  checkReplies(`
    average annual gas exports from 2022 to 2024 => answer: {gas-exports 2022..2024 / 3} | a year
    average quarterly gas flared in 2024 => answer: {gas-flared 2024 / 4} | a quarter
    average yearly gas production, 2022 to 2025 => answer: {gas 2022..2025 / 4} | a year
    average monthly gas flared in 2024 => answer: {gas-flared 2024 / 12} | a month
    average of the highest and lowest gas month in 2024 => not_covered: !{gas 2024 / 12}
    a third of gas exports in 2024 => not_covered
    a quarter of gas exports in 2024 => not_covered
    gas year 2024 gas exports => not_covered
    gas exports in each quarter of 2024 => answer: {gas-exports 2024-01..2024-03}
  `);
});

test('several months have their total or average in the first line', () => {
  checkReplies(`
    crude production in 2024 in litres => answer: {crude 2024 * 366 * 158.987294928 / 1000000} billion litres
    How much gas was flared and how much was exported in 2024? => answer: {gas-flared 2024} | {gas-exports 2024} | in total
    gas exports in 2023 and crude production in 2024 => answer: {gas-exports 2023} | {crude 2024} | on average
    gas exported per day in 2024 in million cubic feet => answer: {gas-exports 2024 / 366}
    crude and condensate production in 2024 separately => answer: {crude 2024} | {condensate 2024}
    crude oil and gas exports by month in 2025 => answer: !on average
  `);
});

test('what a figure lacks is said for the right reason', () => {
  checkReplies(`
    volume of diesel in stock in May 2026 => answer: No volume is published. | {diesel-stock-days 2026-05} days
    gas shrinkage in August 2026 => not_covered: ~The source has no usable figure for August 2026. | !not published yet
    gas shrinkage in September 2026 => not_covered: ~not published yet
    condensate production in May 2019 => not_covered: !Central Bank
    percent change in petrol imports from May to June 2026 => answer: {petrol-imports 2026-06 - petrol-imports 2026-05}
    percent change in cooking gas imports from March to April 2025 => answer: ~March 2025 was 0, so there is no percentage.
  `);
});

test('more ways to ask for a figure', () => {
  checkReplies(`
    crude oil production in the eighth month of 2026 => answer: {crude 2026-08} | August 2026
    crude production in March 2026 according to NUPRC => answer: {crude 2026-03}
    diesel supply in May 2026 according to the NMDPRA => answer: {diesel-supply 2026-05}
    diesel supply in May 2026 according to NUPRC => not_covered
    mean Bonny Light price in 2015 => answer: {price-crude 2015}
    mean associated gas production in 2023 => answer: {gas-associated 2023 / 12}
    in which month of 2026 were most rigs active => answer: {max rigs-active 2026}
    what part of diesel supply was imported in May 2026 => answer: {diesel-imports 2026-05 / diesel-supply 2026-05 * 100}%
    average crude from the start of 2024 until March 2024 => answer: {crude 2024-01..2024-03}
    by how many percentage points did the flared share of gas move from May to June 2026 => answer: percentage points
    lowest crude production in the record => answer: {min crude-cbn ever}
    how much did gas flared move from March to April 2026 => answer: {gas-flared 2026-04 - gas-flared 2026-03}
    how much diesel did domestic refineries deliver in May 2026 => answer: {diesel-supply-domestic 2026-05}
  `);
});
