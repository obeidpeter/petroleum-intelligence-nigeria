// Questions with two times or two figures, where one says which months the other is about.
import test from 'node:test';
import { checkReplies } from '../../fixtures/whole.ts';

test('two times after two things are one span, and two times of one thing are two', () => {
  checkReplies(`
    gap between the best and the worst month for gas exports between March 2024 and February 2026 => answer: March 2024 to February 2026 | {max gas-exports 2024-03..2026-02 - min gas-exports 2024-03..2026-02}
    how wide was the gap between the highest and lowest diesel supply between January and October 2026 => answer: January to October 2026 | {max diesel-supply 2026-01..2026-10 - min diesel-supply 2026-01..2026-10}
    difference between gas exports and domestic gas sales between 2022 and 2024 => answer: {gas-exports 2022..2024 - domestic 2022..2024}
    gap between diesel imports and petrol imports, February to May 2026 => answer: February to May 2026
    compare the best and worst month for crude oil between June 2025 and May 2026 => answer|not_covered: !June 2025 and May 2026
    difference in crude production between May 2025 and May 2026 => answer: {crude 2026-05 - crude 2025-05}
    what is the difference between 2022 and 2024 for gas flared => answer: 2022 and 2024
  `);
});

test('another figure picks the month, wherever its words stand', () => {
  checkReplies(`
    when crude production was lowest in 2024, what was the oil price => answer: [min crude 2024] | {price-crude@min crude 2024}
    gas flared in the worst month for crude production in 2025 => answer: [min crude 2025] | {gas-flared@min crude 2025}
    domestic gas sales in the peak month for gas exports in 2024 => answer: [max gas-exports 2024] | {domestic@max gas-exports 2024}
    in the worst month for gas flaring in 2022, what were gas exports? => answer: [max gas-flared 2022] | {gas-exports@max gas-flared 2022}
    diesel imports in the month diesel supply was highest in 2026 => answer: [max diesel-supply 2026] | {diesel-imports@max diesel-supply 2026}
    oil price in the third highest month for crude oil in 2024 => answer: ~third highest figure for crude oil in 2024
    gas exports in the two best months for gross gas in 2025 => answer: [max gas 2025] | {gas-exports@max gas 2025}
  `);
});

test('a month beside the one that is picked, and two questions, are no such month', () => {
  checkReplies(`
    crude production in the month after the highest oil price => not_covered
    when was gas flaring highest in 2024 and what were gas exports => answer: [max gas-flared 2024] | ~Not answered here
    highest petrol supply and petrol imports in 2025 => answer: {max petrol-supply 2025} | {max petrol-imports 2025}
    average crude oil in 2024 without condensate => answer: {crude 2024} | ~has no condensate
    petrol imports minus petrol from domestic refineries in June 2026 => answer: {petrol-imports 2026-06 - petrol-supply-domestic 2026-06}
    gas flared less gas shrinkage in May 2026 => answer: {gas-flared 2026-05 - gas-shrinkage 2026-05}
    crude oil minus condensate in May 2026 => not_covered: ~no condensate in it
  `);
});

test('one figure at two times is set in percent of itself', () => {
  checkReplies(`
    what percentage of the gas exported in 2024 was exported in March? => answer: {gas-exports 2024-03 / gas-exports 2024 * 100}%
    gas flared in the first half of 2023 as a percentage of gas flared in 2023 => answer: {gas-flared 2023-01..2023-06 / gas-flared 2023 * 100}%
    petrol supply in August 2026 as a percentage of petrol supply in August 2025 => answer: {petrol-supply 2026-08 / petrol-supply 2025-08 * 100}%
    oil price in 2024 as a percentage of the oil price in 2022 => answer: {price-crude 2024 / price-crude 2022 * 100}%
    total rigs in March 2026 as a percentage of total rigs in March 2025 => answer: {rigs-total 2026-03 / rigs-total 2025-03 * 100}%
    total rigs in May 2026 as a percentage of total rigs in May 2025 => not_covered: ~No percentage
    diesel stock days in July 2026 as a percentage of diesel stock days in June 2026 => answer: {diesel-stock-days 2026-07 / diesel-stock-days 2026-06 * 100}%
    what share of the gas sold at home in 2023 was sold in the last quarter => answer|not_covered: !100.00%
    gas exports as a percentage of last year => not_covered
    crude as a percentage of the year before => not_covered
  `);
});

test('a share over the last months uses those that both figures have', () => {
  checkReplies(`
    gas shrinkage as a percentage of gross gas in the last 3 months => answer: %
    gas shrinkage as a share of gas utilised over the last 9 months => answer: %
    active rigs as a percentage of all rigs in 2024 => answer: ~on average
  `);
});
