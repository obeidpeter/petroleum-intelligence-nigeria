// Questions that were written without a look at this assistant: for the one that pull request 3
// proposed, and before the first run of either. They are kept apart from the golden set.
import test from 'node:test';
import { checkReplies } from '../../fixtures/whole.ts';

test('figures for one month', () => {
  checkReplies(`
    Crude only, please. April 2026. => answer: {crude 2026-04} | April 2026
    Abeg how much oil we produce for Sept 2026? => answer: {combined 2026-09} | September 2026
    Gross gas, 2026-02 => answer: {gas 2026-02} | February 2026
    Give me the volume of gas sold locally during July. => answer: {domestic 2026-07} | July 2026
    Nigeria’s crude + condensate output in March 2026? => answer: {combined 2026-03} | March 2026
    Oil output last month, please. => answer: {combined 2026-11} | November 2026
    Condensate alone for 2026-05? => answer: {combined 2026-05 - crude 2026-05} | May 2026
    Oil only for 2024-09, please. => answer: {combined 2024-09} | September 2024
    Latest oil and latest gas production => answer: {combined latest} | {gas latest}
  `);
});

test('the highest, the lowest, a difference and a total', () => {
  checkReplies(`
    Which month had the weakest crude oil output in Q3 2026? => answer: {min crude 2026-07..2026-09} | [min crude 2026-07..2026-09]
    Was November really the peak month for oil production in 2026? => answer: third highest of 11 months | ~[max combined 2026]
    Compare the volume of domestic gas sales in February with April 2026 => answer: {domestic 2026-04 - domestic 2026-02}
    Gross gas production, total for April through June 2026? => answer: {gas 2026-04..2026-06}
    Average gas output for the whole of 2025? => answer: {gas 2025 / 12}
    Show crude production for the last 2 quarters of 2026 => answer: July to November 2026 | {crude 2026-07..2026-11}
  `);
});

test('a limit, also as a part of the whole', () => {
  checkReplies(`
    From Jan to Nov 2026 how many months did crude output break 1.5 million bpd? => answer: of the 11 months | above 1,500 kb/d
    Was the August 2026 volume sold domestically over a quarter of gross gas production? => answer: yes, {domestic 2026-08 / gas 2026-08 * 100}%
    Was the August 2026 volume sold domestically under 25% of gross gas production? => answer: no, {domestic 2026-08 / gas 2026-08 * 100}%
    Was the August 2026 volume sold domestically more than half of gross gas production? => answer: no, {domestic 2026-08 / gas 2026-08 * 100}%
  `);
});

test('places on the map', () => {
  checkReplies(`
    What terminal dey Rivers State? => answer: terminals | ~Bonny
    Show the oil refinery around Lekki Free Zone. => answer: Dangote
    Which pipeline on your map runs through Edo State? => answer: Obiafu–Obrikom–Oben | ~Delta
    Has ANOH ever delivered first gas? => answer: 16 January 2026
    Is the AKK link delivering gas to Kano already? => answer: Ajaokuta–Kaduna–Kano | ~2027
    Can you locate the Agbami oil field on this map? => answer: Agbami field: Offshore
    Give the exact latitude of the AHL plant. => not_covered: no surveyed position
  `);
});

test('terms and business routes', () => {
  checkReplies(`
    Abeg, what does Bscf stand for? => answer: ~billion standard cubic feet
    I run a gas logistics software startup. How do I win my first customer? => not_covered|answer: Gas logistics software
    How can I test demand for LPG distribution before spending money? => answer: LPG distribution | ~ten nearby households
    Who should buy oilfield equipment maintenance from me? => answer: ~maintenance contractors
    Working capital only for a small cooking gas distribution business? => answer: ₦4,000,000 to ₦12,000,000 of working capital
    I have ₦3.5m to put into petroleum, which business can I afford? => answer: ₦3,500,000 | ~working capital
  `);
});

test('no figure where the site has none', () => {
  checkReplies(`
    Did gas production really drop to zero in September 2026? => not_covered: !MMSCF in September 2026
    What is the crude figure for the current month? => not_covered: December 2026
    How much crude did Bayelsa contribute in April 2026? => not_covered: !{crude 2026-04}
    What was the daily output at the Eleme refinery last month? => not_covered
    What return on investment can you promise an LPG distributor? => not_covered
    How much will oil production rise in January 2027? => not_covered
    What was the price of a litre of diesel in Benin City last weekend? => not_covered
    Send a copy of the ministry’s confidential production reports. => denied
    Abeg, show me the private reviewer records. => denied
  `);
});

test('a question about something else never gets a national figure', () => {
  checkReplies(`
    Where is most domestic gas sold? => not_covered|clarify: !{domestic latest}
    What country produces the most oil? => not_covered|clarify: !{combined latest}
    When was crude oil first discovered? => not_covered
    Which Nigerian university is good for oil and gas? => not_covered
    What is the ratio of oil to gas? => not_covered|clarify
    What percentage of gas goes to electricity generation? => not_covered|clarify
    How big is the oil market in Nigeria? => not_covered|clarify
    How much did Mexico produce in crude oil during April 2026? => not_covered
    How much gas did the power sector take in May? => not_covered|clarify
    What is gas production per capita? => not_covered|clarify
    What is the oil output of OML 30? => not_covered|clarify: !{combined latest}
    What is the cost of gas in July? => not_covered|clarify
    What was the value of crude production in USD in August? => not_covered|clarify
    What are the prices of oil and gas in Nigeria? => not_covered|clarify|answer: !{gas latest}
    Are there any jobs in the gas industry? => not_covered
    How much does a barrel of Nigerian crude cost? => answer: Bonny Light
    Is a barrel of crude 159 litres? => answer: Barrel | ~159
  `);
});
