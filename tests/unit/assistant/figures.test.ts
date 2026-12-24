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
