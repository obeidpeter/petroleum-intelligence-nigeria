// Questions about several figures, shares and units, with the answer that each one should get. They
// were written before the code, and worked out by hand from data/. How a line is written:
//
//   question => operation; measures; months; figures | words
//
//   operation  the one in the query of an answer. "refuse" is a reply without an answer, "ask" a
//              question back, "no" anything but an answer. "gap compare" is an answer that the
//              assistant cannot give yet, because it does not read the words, and refuses
//   measures   those in the query, in any order
//   months     "2026-06", "2026-01..2026-08", "latest" and "2026" (its published months) for each
//              measure, "common" for the latest month that all of them have
//   figures    each has to be in the reply. One with a star has to be in the title as well
//   words      each has to be somewhere in the reply
//
// A figure is worked out from data/ when the test runs, so that new files change nothing here:
//
//   crude@2026-06                          the published figure of a month
//   sum(domestic@2026-01..2026-06)         added up. mean(), max() and min() are the plain ones
//   vol(crude@2026-06)                     each month multiplied by its days, then added up
//   day(gas@2026)                          the amount of all months divided by all their days
//
// "condensate" is oil and condensate minus crude oil. The date is 2026-12-23, and the figures end
// where they ended then, see lastMonths.
import { fileURLToPath } from 'node:url';
import type { Context } from '../../src/assistant/contract.ts';
import { contextFor } from '../../src/assistant/pipeline.ts';
import { realContext } from './assistant.ts';
import { factsUntil } from './worked.ts';

const list = `
# Several figures side by side
How much oil and gas did Nigeria produce in August 2026? => point; combined, gas; 2026-08; *combined@2026-08, *gas@2026-08
crude and gas for june => point; crude, gas; 2026-06; *crude@2026-06, *gas@2026-06
Petrol, diesel and cooking gas supply in October 2026 => point; petrol-supply, diesel-supply, lpg-supply; 2026-10; petrol-supply@2026-10, diesel-supply@2026-10, lpg-supply@2026-10
abeg how much crude and how much condensate we pump for November => point; crude, condensate; 2026-11; *crude@2026-11, *condensate@2026-11
gas flared and gas exported, May 2026 => point; gas-flared, gas-exports; 2026-05; *gas-flared@2026-05, *gas-exports@2026-05
Give me petrol imports and petrol consumption for the latest month => latest; petrol-imports, petrol-consumption; latest; *petrol-imports@latest, *petrol-consumption@latest
latest oil price and latest crude production => latest; price-crude, crude; latest; *price-crude@latest, *crude@latest
rigs and oil output in March 2026 => point; rigs-active, combined; 2026-03; *rigs-active@2026-03, *combined@2026-03
What were the oil price and oil production in October 2026? => point; price-crude, combined; 2026-10; *price-crude@2026-10, *combined@2026-10
Oil in June 2026 and gas in July 2026 => point; combined, gas; 2026-06, 2026-07; *combined@2026-06, *gas@2026-07
In June crude oil, in July gas production => point; crude, gas; 2026-06, 2026-07; *crude@2026-06, *gas@2026-07
crude production May 2026 & gas flared August 2026 => point; crude, gas-flared; 2026-05, 2026-08; *crude@2026-05, *gas-flared@2026-08
diesel imports and petrol imports from August to October 2026 => list; diesel-imports, petrol-imports; 2026-08..2026-10; diesel-imports@2026-08, diesel-imports@2026-09, diesel-imports@2026-10, petrol-imports@2026-09
crude and condensate separately for June and July 2026 => list; crude, condensate; 2026-06, 2026-07; crude@2026-06, crude@2026-07, condensate@2026-06, condensate@2026-07
gas to power and gas to industry in the last three months => list; gas-to-power, gas-to-industry; 2026-09..2026-11; gas-to-power@2026-09, gas-to-industry@2026-11
associated and non-associated gas production in Q1 2026 => list; gas-associated, gas-nonassociated; 2026-01..2026-03; gas-associated@2026-01, gas-associated@2026-03, gas-nonassociated@2026-02
How many rigs were active, on standby and stacked in March 2026? => point; rigs-active, rigs-standby, rigs-stacked; 2026-03; rigs-active@2026-03, rigs-standby@2026-03, rigs-stacked@2026-03
Compare crude oil and gas production for July => compare; crude, gas; 2026-07; *crude@2026-07, *gas@2026-07 | barrels
oil vs gas june 2026 => compare; combined, gas; 2026-06; *combined@2026-06, *gas@2026-06
domestic gas sales, gas exports and field use for August => point; domestic, gas-exports, gas-field-use; 2026-08; domestic@2026-08, gas-exports@2026-08, gas-field-use@2026-08
petrol stock and diesel stock in november 2026 => point; petrol-stock-days, diesel-stock-days; 2026-11; *petrol-stock-days@2026-11, *diesel-stock-days@2026-11
gas prodution and domstic gas sales agust => point; gas, domestic; 2026-08; *gas@2026-08, *domestic@2026-08
wetin be oil and gas production for February => point; combined, gas; 2026-02; *combined@2026-02, *gas@2026-02
Oil production, crude oil only and condensate: November 2026 => point; combined, crude, condensate; 2026-11; combined@2026-11, crude@2026-11, condensate@2026-11
Oil and gas production in October 2026 => point; combined, gas; 2026-10; *combined@2026-10 | October 2026 is not published yet, August 2026
crude oil and oil price in November 2026 => point; crude, price-crude; 2026-11; *crude@2026-11 | October 2026
oil and gas production in December 2026 => refuse; combined, gas; 2026-12 | not published yet, November 2026, August 2026
aviation fuel supply and aviation fuel consumption, October 2026 => point; aviation-fuel-supply, aviation-fuel-consumption; 2026-10; *aviation-fuel-supply@2026-10, *aviation-fuel-consumption@2026-10
Monthly petrol imports and domestic petrol supply this year => list; petrol-imports, petrol-supply-domestic; 2026; petrol-imports@2026-01, petrol-supply-domestic@2026-11
In May, how much gas did we produce, how much did we flare and how much did we sell abroad? => point; gas, gas-flared, gas-exports; 2026-05; gas@2026-05, gas-flared@2026-05, gas-exports@2026-05
Oil and gas production by Shell in June => no
Oil and gas production in Rivers State in June 2026 => no
oil and gas reserves in 2026 => no
Forecast oil and gas production for 2027 => no

# One figure against another
What is the difference between gas production and gas exports in August 2026? => difference; gas, gas-exports; 2026-08; *gas@2026-08 - gas-exports@2026-08, gas@2026-08, gas-exports@2026-08
Is crude higher than condensate in June 2026? => compare; crude, condensate; 2026-06; *crude@2026-06 - condensate@2026-06, crude@2026-06, condensate@2026-06 | higher
which one pass for October, petrol wey we import or diesel wey we import => compare; petrol-imports, diesel-imports; 2026-10; *petrol-imports@2026-10 - diesel-imports@2026-10
Did Nigeria import more petrol than it refined at home in October 2026? => gap compare; petrol-imports, petrol-supply-domestic; 2026-10; *petrol-supply-domestic@2026-10 - petrol-imports@2026-10 | lower
Petrol supply versus petrol consumption, October 2026 => compare; petrol-supply, petrol-consumption; 2026-10; *petrol-supply@2026-10 - petrol-consumption@2026-10
How much more gas was produced than sold locally in August 2026? => difference; gas, domestic; 2026-08; *gas@2026-08 - domestic@2026-08
petrol supply minus petrol consumption in October 2026 => difference; petrol-supply, petrol-consumption; 2026-10; *petrol-supply@2026-10 - petrol-consumption@2026-10
gas production minus gas flared, August 2026 => difference; gas, gas-flared; 2026-08; *gas@2026-08 - gas-flared@2026-08
gas production without the gas flared in August 2026 => difference; gas, gas-flared; 2026-08; *gas@2026-08 - gas-flared@2026-08
What is the gap between petrol supply and petrol consumption? => difference; petrol-supply, petrol-consumption; common; *petrol-supply@latest - petrol-consumption@latest
How many times higher is gas production than gas flared in June 2026? => compare; gas, gas-flared; 2026-06; *gas@2026-06 / gas-flared@2026-06
ratio of crude to condensate in November 2026 => compare; crude, condensate; 2026-11; *crude@2026-11 / condensate@2026-11
ratio of gas exports to domestic gas sales, Q1 2026 => compare; gas-exports, domestic; 2026-01..2026-03; *sum(gas-exports@2026-01..2026-03) / sum(domestic@2026-01..2026-03)
Compare domestic gas sales with gas exports from January to June 2026 => compare; domestic, gas-exports; 2026-01..2026-06; sum(domestic@2026-01..2026-06), sum(gas-exports@2026-01..2026-06), *sum(gas-exports@2026-01..2026-06) - sum(domestic@2026-01..2026-06)
Compare crude oil with condensate in the first half of 2026 => compare; crude, condensate; 2026-01..2026-06; day(crude@2026-01..2026-06), day(condensate@2026-01..2026-06), *day(crude@2026-01..2026-06) - day(condensate@2026-01..2026-06)
Which was larger in 2025, gas exports or domestic gas sales? => compare; gas-exports, domestic; 2025; *sum(gas-exports@2025) - sum(domestic@2025) | higher
Which is highest in November 2026, petrol, diesel or aviation fuel consumption? => rank; petrol-consumption, diesel-consumption, aviation-fuel-consumption; 2026-11; *petrol-consumption@2026-11, diesel-consumption@2026-11, aviation-fuel-consumption@2026-11
Rank domestic gas sales, gas exports and gas flared for August 2026 => rank; domestic, gas-exports, gas-flared; 2026-08; *gas-exports@2026-08, domestic@2026-08, gas-flared@2026-08
Is oil production higher than gas production in August 2026? => refuse; combined, gas; 2026-08; combined@2026-08, gas@2026-08 | barrels, cubic feet
What is the difference between oil and gas production in August 2026? => refuse; combined, gas; 2026-08; combined@2026-08, gas@2026-08 | barrels, cubic feet
crude oil minus condensate in October 2026 => no
Compare petrol imports with petrol from domestic refineries, November 2026 => compare; petrol-imports, petrol-supply-domestic; 2026-11; *petrol-supply-domestic@2026-11 - petrol-imports@2026-11
Difference between active rigs and stacked rigs in March 2026 => difference; rigs-active, rigs-stacked; 2026-03; *rigs-active@2026-03 - rigs-stacked@2026-03
how much bigger is petrol consumption than diesel consumption in October 2026 => difference; petrol-consumption, diesel-consumption; 2026-10; *petrol-consumption@2026-10 - diesel-consumption@2026-10
Compare gas production and gas supply in August 2026 => compare; gas, gas-supply; 2026-08; gas@2026-08, gas-supply@2026-08, gas@2026-08 / 31000 | NUPRC, NMDPRA
Compare crude production with crude received by refineries in October 2026 => compare; crude, crude-to-refineries; 2026-10; crude@2026-10, crude-to-refineries@2026-10 | imported
Compare the flared share with the domestic share of gas in August 2026 => compare; gas-flared-share, domestic-share; 2026-08; *(domestic@2026-08 - gas-flared@2026-08) / gas@2026-08 * 100 | percentage points
Compare oil production in June 2026 with gas production in July 2026 => compare; combined, gas; 2026-06, 2026-07; combined@2026-06, gas@2026-07
Which is bigger, gas exports or gas flared, in June 2026? => compare; gas-exports, gas-flared; 2026-06; *gas-exports@2026-06 - gas-flared@2026-06 | higher
How much gas was not flared in June 2026? => difference; gas, gas-flared; 2026-06; *gas@2026-06 - gas-flared@2026-06
gas production, not gas exports, in June 2026 => no
Did petrol imports exceed domestic petrol supply in October 2026? => compare; petrol-imports, petrol-supply-domestic; 2026-10; *petrol-supply-domestic@2026-10 - petrol-imports@2026-10 | No.
petrol imports against diesel imports in October 2026 => compare; petrol-imports, diesel-imports; 2026-10; *petrol-imports@2026-10 - diesel-imports@2026-10 | higher
What is the difference between crude oil and condensate in June 2026? => difference; crude, condensate; 2026-06; *crude@2026-06 - condensate@2026-06
Compare gas exports in July 2026 with domestic gas sales in August 2026 => compare; gas-exports, domestic; 2026-07, 2026-08; gas-exports@2026-07, domestic@2026-08, *gas-exports@2026-07 - domestic@2026-08
Difference between gas production and gas exports in October 2026 => refuse; gas, gas-exports; 2026-10 | not published yet, August 2026
Compare Shell and Chevron oil and gas production => no
Is petrol more expensive than diesel? => no
How far is petrol consumption from petrol demand in October? => no

# A calculation for each of several figures
Which month was highest for crude and for condensate in 2026? => max; crude, condensate; 2026; *max(crude@2026), *max(condensate@2026)
Highest oil production and highest gas production in 2025 => max; combined, gas; 2025; *max(combined@2025), *max(gas@2025)
lowest month for petrol imports and diesel imports this year => min; petrol-imports, diesel-imports; 2026; *min(petrol-imports@2026), *min(diesel-imports@2026)
highest and lowest oil and gas production in 2026 => max; combined, gas; 2026; max(combined@2026), min(combined@2026), max(gas@2026), min(gas@2026)
highest oil month and lowest gas month in 2026 => max; combined, gas; 2026; *max(combined@2026), *min(gas@2026)
Average crude and condensate separately, January to June 2026 => mean; crude, condensate; 2026-01..2026-06; *day(crude@2026-01..2026-06), *day(condensate@2026-01..2026-06)
average petrol, diesel and cooking gas supply in 2026 => mean; petrol-supply, diesel-supply, lpg-supply; 2026; day(petrol-supply@2026), day(diesel-supply@2026), day(lpg-supply@2026)
What was the average oil price and average crude production in Q1 2026? => mean; price-crude, crude; 2026-01..2026-03; *mean(price-crude@2026-01..2026-03), *day(crude@2026-01..2026-03)
mean domestic sales and mean gas exports, 2025 => mean; domestic, gas-exports; 2025; *mean(domestic@2025), *mean(gas-exports@2025)
Average oil and gas production in 2026 => mean; combined, gas; 2026; *day(combined@2026), *mean(gas@2026)
total gas flared and total gas exported in the first half of 2026 => sum; gas-flared, gas-exports; 2026-01..2026-06; *sum(gas-flared@2026-01..2026-06), *sum(gas-exports@2026-01..2026-06)
Total oil and gas production in Q2 2026 => sum; combined, gas; 2026-04..2026-06; *vol(combined@2026-04..2026-06) / 1000, *sum(gas@2026-04..2026-06)
Q1 2026 total for crude and gas => sum; crude, gas; 2026-01..2026-03; *vol(crude@2026-01..2026-03) / 1000, *sum(gas@2026-01..2026-03)
average crude and total gas in Q2 2026 => mean; crude, gas; 2026-04..2026-06; *day(crude@2026-04..2026-06), *sum(gas@2026-04..2026-06)
How did crude oil and condensate change from June to July 2026, separately? => difference; crude, condensate; 2026-06..2026-07; *crude@2026-07 - crude@2026-06, *condensate@2026-07 - condensate@2026-06, crude@2026-06, condensate@2026-07
How did gas production and domestic gas sales change between June and August 2026? => difference; gas, domestic; 2026-06..2026-08; *gas@2026-08 - gas@2026-06, *domestic@2026-08 - domestic@2026-06
Did oil and gas production rise in August 2026? => difference; combined, gas; 2026-07, 2026-08; *combined@2026-08 - combined@2026-07, *gas@2026-08 - gas@2026-07
By what percentage did petrol imports and petrol consumption change from October to November 2026? => difference; petrol-imports, petrol-consumption; 2026-10..2026-11; (petrol-imports@2026-11 / petrol-imports@2026-10 - 1) * 100, (petrol-consumption@2026-11 / petrol-consumption@2026-10 - 1) * 100
Was June better than May 2026 for oil and gas? => compare; combined, gas; 2026-05, 2026-06; *combined@2026-06 - combined@2026-05, *gas@2026-06 - gas@2026-05
compare crude and gas production in June and July 2026 => compare; crude, gas; 2026-06, 2026-07; crude@2026-06, crude@2026-07, gas@2026-06, gas@2026-07
year on year change in oil and gas for August 2026 => difference; combined, gas; 2025-08, 2026-08; *combined@2026-08 - combined@2025-08, *gas@2026-08 - gas@2025-08
trend of crude oil and gas production in 2026 => trend; crude, gas; 2026; crude@2026-11 - crude@2026-01, gas@2026-08 - gas@2026-01
Are petrol imports and petrol consumption rising since June 2026? => trend; petrol-imports, petrol-consumption; 2026-06..2026-11; petrol-imports@2026-11 - petrol-imports@2026-06, petrol-consumption@2026-11 - petrol-consumption@2026-06
chart of oil production and oil price from January to October 2026 => trend; combined, price-crude; 2026-01..2026-10; combined@2026-10 - combined@2026-01, price-crude@2026-10 - price-crude@2026-01
crude and gas by month from March to May 2026 => list; crude, gas; 2026-03..2026-05; crude@2026-03, crude@2026-04, crude@2026-05, gas@2026-03, gas@2026-04, gas@2026-05
which month oil and gas high pass for 2026 => max; combined, gas; 2026; *max(combined@2026), *max(gas@2026)
top three months for crude and for gas in 2026 => rank; crude, gas; 2026; max(crude@2026), max(gas@2026), crude@2026-06, crude@2026-05, gas@2026-05, gas@2026-06
Average oil and gas production in December 2026 => refuse; combined, gas; 2026-12
median oil and gas production in 2026 => no
Why did oil and gas production fall in February 2026? => no
correlation between oil price and crude production => no

# Adding up, and what something is made of
Petrol imports and domestic petrol supply together in October 2026 => sum; petrol-imports, petrol-supply-domestic; 2026-10; *petrol-supply@2026-10, petrol-imports@2026-10, petrol-supply-domestic@2026-10
sum of associated and non-associated gas in June 2026 => sum; gas-associated, gas-nonassociated; 2026-06; *gas@2026-06
Add domestic gas sales and gas exports for August 2026 => sum; domestic, gas-exports; 2026-08; *domestic@2026-08 + gas-exports@2026-08
gas exports plus domestic gas sales in July 2026 => sum; domestic, gas-exports; 2026-07; *domestic@2026-07 + gas-exports@2026-07
field use plus domestic gas sales plus gas exports, June 2026 => sum; gas-field-use, domestic, gas-exports; 2026-06; *gas-utilised@2026-06
total of active, standby, stacked and moving rigs in March 2026 => sum; rigs-active, rigs-standby, rigs-stacked, rigs-moving; 2026-03; *rigs-total@2026-03
Petrol imports plus diesel imports in October 2026 => refuse; petrol-imports, diesel-imports; 2026-10; petrol-imports@2026-10, diesel-imports@2026-10
crude oil plus oil and condensate, June 2026 => refuse; crude, combined; 2026-06; crude@2026-06, combined@2026-06 | twice
Add gas flared and associated gas for May 2026 => refuse; gas-flared, gas-associated; 2026-05; gas-flared@2026-05, gas-associated@2026-05
Add up oil and gas production for August 2026 => refuse; combined, gas; 2026-08; combined@2026-08, gas@2026-08 | barrels, cubic feet
gas flared plus gas exports, June 2026 => sum; gas-flared, gas-exports; 2026-06; *gas-flared@2026-06 + gas-exports@2026-06
domestic gas sales and gas exports together from January to March 2026 => sum; domestic, gas-exports; 2026-01..2026-03; *sum(domestic@2026-01..2026-03) + sum(gas-exports@2026-01..2026-03)
petrol imports plus domestic petrol supply in the first quarter of 2026 => sum; petrol-imports, petrol-supply-domestic; 2026-01..2026-03; *vol(petrol-supply@2026-01..2026-03)
Breakdown of gas production in June 2026 => share; gas, gas-utilised, gas-flared, gas-shrinkage, gas-associated, gas-nonassociated; 2026-06; gas@2026-06, gas-flared@2026-06, gas-flared@2026-06 / gas@2026-06 * 100, gas-associated@2026-06 / gas@2026-06 * 100
breakdown of petrol supply, November 2026 => share; petrol-supply, petrol-supply-domestic, petrol-imports; 2026-11; *petrol-imports@2026-11 / petrol-supply@2026-11 * 100, *petrol-supply-domestic@2026-11 / petrol-supply@2026-11 * 100
Give me a breakdown of oil and condensate production for October 2026 => share; combined, crude, condensate; 2026-10; *crude@2026-10 / combined@2026-10 * 100, *condensate@2026-10 / combined@2026-10 * 100
break down the rigs in March 2026 => share; rigs-total, rigs-active, rigs-standby, rigs-stacked, rigs-moving; 2026-03; rigs-active@2026-03, rigs-standby@2026-03, rigs-stacked@2026-03, rigs-moving@2026-03, rigs-total@2026-03
What is gas utilised made up of in August 2026? => share; gas-utilised, gas-field-use, domestic, gas-exports; 2026-08; gas-field-use@2026-08 / gas-utilised@2026-08 * 100, domestic@2026-08 / gas-utilised@2026-08 * 100, gas-exports@2026-08 / gas-utilised@2026-08 * 100
breakdown of gas production => share; gas, gas-utilised, gas-flared, gas-shrinkage, gas-associated, gas-nonassociated; 2026-06; gas-shrinkage@2026-06 | the latest month
breakdown of gas production in August 2026 => share; gas, gas-utilised, gas-flared, gas-shrinkage, gas-associated, gas-nonassociated; 2026-08; gas-utilised@2026-08 / gas@2026-08 * 100 | no figure
breakdown of gas production in November 2024 => share; gas, gas-utilised, gas-flared, gas-shrinkage, gas-associated, gas-nonassociated; 2024-11; gas-associated@2024-11 | 54.16 MMSCF
breakdown of diesel supply in 2025 => share; diesel-supply, diesel-supply-domestic, diesel-imports; 2025; *vol(diesel-imports@2025) / vol(diesel-supply@2025) * 100
breakdown of cooking gas supply in October 2026 => share; lpg-supply, lpg-supply-domestic, lpg-imports; 2026-10; *lpg-imports@2026-10 / lpg-supply@2026-10 * 100
How much of the November 2026 oil figure is crude and how much is condensate? => point; crude, condensate; 2026-11; *crude@2026-11, *condensate@2026-11
What was crude oil and condensate output in October 2026, and how much of it was condensate? => point; combined, condensate; 2026-10; *combined@2026-10, *condensate@2026-10
breakdown of crude oil production in June 2026 => refuse; crude
breakdown of gas production in October 2026 => refuse; gas; 2026-10 | August 2026
breakdown of oil production by company in June 2026 => no
breakdown of gas production by state => no
Total petrol, diesel and aviation fuel consumption in October 2026 => refuse; petrol-consumption, diesel-consumption, aviation-fuel-consumption; 2026-10; petrol-consumption@2026-10

# Shares
What share of gas production was flared in 2025? => share; gas-flared-share; 2025; *sum(gas-flared@2025) / sum(gas@2025) * 100
What percentage of gas was sold locally from March to May 2026? => share; domestic-share; 2026-03..2026-05; *sum(domestic@2026-03..2026-05) / sum(gas@2026-03..2026-05) * 100
condensate share of oil and condensate in Q2 2026 => share; condensate-share; 2026-04..2026-06; *vol(condensate@2026-04..2026-06) / vol(combined@2026-04..2026-06) * 100
What percentage of petrol supply was imported in October 2026? => share; petrol-imports, petrol-supply; 2026-10; *petrol-imports@2026-10 / petrol-supply@2026-10 * 100
petrol imports as a share of petrol supply, November 2026 => share; petrol-imports, petrol-supply; 2026-11; *petrol-imports@2026-11 / petrol-supply@2026-11 * 100
What share of diesel supply came from imports in 2026? => share; diesel-imports, diesel-supply; 2026; *vol(diesel-imports@2026) / vol(diesel-supply@2026) * 100
what percent of oil and condensate is crude in October 2026 => share; crude, combined; 2026-10; *crude@2026-10 / combined@2026-10 * 100
gas exports as a percentage of gas production in August 2026 => share; gas-exports, gas; 2026-08; *gas-exports@2026-08 / gas@2026-08 * 100
What proportion of gas utilised was exported in June 2026? => share; gas-exports, gas-utilised; 2026-06; *gas-exports@2026-06 / gas-utilised@2026-06 * 100
What share of gas supply goes to power plants? => share; gas-to-power, gas-supply; common; *gas-to-power@latest / gas-supply@latest * 100
What percentage of rigs were active in March 2026? => share; rigs-active, rigs-total; 2026-03; *rigs-active@2026-03 / rigs-total@2026-03 * 100
associated gas as a share of gas production, May 2026 => share; gas-associated, gas; 2026-05; *gas-associated@2026-05 / gas@2026-05 * 100
condensate share for each month from August to November 2026 => share; condensate-share; 2026-08..2026-11; condensate@2026-08 / combined@2026-08 * 100, condensate@2026-11 / combined@2026-11 * 100
petrol imports as a share of petrol supply for each month from September to November 2026 => share; petrol-imports, petrol-supply; 2026-09..2026-11; petrol-imports@2026-09 / petrol-supply@2026-09 * 100, petrol-imports@2026-11 / petrol-supply@2026-11 * 100
In which month of 2026 were petrol imports the highest share of petrol supply? => max; petrol-imports, petrol-supply; 2026; *petrol-imports@2026-07 / petrol-supply@2026-07 * 100 | July 2026
How did gas exports as a share of gas production change from January to August 2026? => difference; gas-exports, gas; 2026-01..2026-08; gas-exports@2026-01 / gas@2026-01 * 100, gas-exports@2026-08 / gas@2026-08 * 100 | percentage points
petrol consumption as a percentage of petrol supply in October 2026 => share; petrol-consumption, petrol-supply; 2026-10; *petrol-consumption@2026-10 / petrol-supply@2026-10 * 100 | not a part
condensate as a percentage of crude oil in June 2026 => share; condensate, crude; 2026-06; *condensate@2026-06 / crude@2026-06 * 100 | not a part
gas to power as a share of gas production in August 2026 => refuse; gas-to-power, gas; 2026-08 | NUPRC, NMDPRA
what share of crude production goes to refineries in October 2026 => refuse; crude-to-refineries, crude; 2026-10 | imported
oil production as a percentage of gas production in August 2026 => refuse; combined, gas; 2026-08 | barrels, cubic feet
What percentage of cooking gas supply was imported in November 2026? => share; lpg-imports, lpg-supply; 2026-11; *lpg-imports@2026-11 / lpg-supply@2026-11 * 100
What share of gas was flared in October 2026? => refuse; gas-flared-share; 2026-10 | not published yet
What share of gas production was flared between 2021 and 2025? => share; gas-flared-share; 2021-01..2025-12; *sum(gas-flared@2021-01..2025-12) / sum(gas@2021-01..2025-12) * 100
condensate share of crude oil in June 2026 => no
Wetin be the percentage of gas wey dem burn for August => point; gas-flared-share; 2026-08; *gas-flared@2026-08 / gas@2026-08 * 100
share of domestic gas sales and gas exports in gas utilised, August 2026 => share; domestic, gas-exports, gas-utilised; 2026-08; domestic@2026-08 / gas-utilised@2026-08 * 100, gas-exports@2026-08 / gas-utilised@2026-08 * 100
What is NNPC's share of oil production in June? => no
What share of oil production comes from offshore? => no
What share of the pump price is tax? => no
Nigeria's share of the OPEC quota => no
What share of gas is wasted? => no

# Units
Crude oil production in June 2026 in barrels per day => point; crude; 2026-06; *crude@2026-06 * 1000
crude for november in million barrels a day => point; crude; 2026-11; *crude@2026-11 / 1000
How many barrels of crude oil did we produce in October 2026? => point; crude; 2026-10; *vol(crude@2026-10) / 1000, crude@2026-10 | 31 days
How many litres of petrol did Nigeria import in October 2026? => point; petrol-imports; 2026-10; *vol(petrol-imports@2026-10), petrol-imports@2026-10
Gas production in Bscf per day in June 2026 => point; gas; 2026-06; *gas@2026-06 / 30000
gas production per day in june 2026 => point; gas; 2026-06; *gas@2026-06 / 30000
daily gas exports in August 2026 => point; gas-exports; 2026-08; *gas-exports@2026-08 / 31000
gas flared in billion cubic feet, May 2026 => point; gas-flared; 2026-05; *gas-flared@2026-05 / 1000
Gas production for August 2026 in cubic metres => point; gas; 2026-08; *gas@2026-08 * 0.028316846592 / 1000 | 0.0283
convert crude oil production in November 2026 to litres per day => point; crude; 2026-11; *crude@2026-11 * 0.158987294928
petrol consumption in barrels a day, October 2026 => point; petrol-consumption; 2026-10; *petrol-consumption@2026-10 / 158.987294928 * 1000000
Cooking gas supply in tonnes for October 2026 => point; lpg-supply; 2026-10; lpg-supply@2026-10 * 1000, vol(lpg-supply@2026-10) * 1000
how many tonnes of cooking gas did we import in July 2026 => point; lpg-imports; 2026-07; *vol(lpg-imports@2026-07) * 1000
gas to power in mmscf per day november 2026 => point; gas-to-power; 2026-11; *gas-to-power@2026-11 * 1000
What is the latest oil production in barrels per day? => latest; combined; latest; *combined@latest * 1000
oil price in dollars per barrel in October 2026 => point; price-crude; 2026-10; *price-crude@2026-10
Oil production from June to August 2026 in million barrels per day => mean; combined; 2026-06..2026-08; combined@2026-06 / 1000, combined@2026-07 / 1000, combined@2026-08 / 1000
How many barrels of crude oil did Nigeria produce in 2025? => sum; crude; 2025; *vol(crude@2025) / 1000
How many barrels of oil did Nigeria produce in total in the first half of 2026? => sum; combined; 2026-01..2026-06; *vol(combined@2026-01..2026-06) / 1000
average gas production in Bscf per day in Q1 2026 => mean; gas; 2026-01..2026-03; *day(gas@2026-01..2026-03) / 1000
average crude production in barrels a day, 2025 => mean; crude; 2025; *day(crude@2025) * 1000
highest gas production in Bscf a day in 2025 => max; gas; 2025; *max(day(gas@2025-01), day(gas@2025-02), day(gas@2025-03), day(gas@2025-04), day(gas@2025-05), day(gas@2025-06), day(gas@2025-07), day(gas@2025-08), day(gas@2025-09), day(gas@2025-10), day(gas@2025-11), day(gas@2025-12)) / 1000
lowest month for domestic gas sales in Bscf in 2026 => min; domestic; 2026; *min(domestic@2026) / 1000
How much higher was crude than condensate in June 2026, in barrels a day? => difference; crude, condensate; 2026-06; *(crude@2026-06 - condensate@2026-06) * 1000
Oil and gas production in August 2026, oil in barrels a day and gas in Bscf => point; combined, gas; 2026-08; *combined@2026-08 * 1000, *gas@2026-08 / 1000
crude and condensate separately in barrels a day for November 2026 => point; crude, condensate; 2026-11; *crude@2026-11 * 1000, *condensate@2026-11 * 1000
Crude oil production in June 2026 in tonnes => refuse; crude; 2026-06 | density
gas production in barrels in August 2026 => refuse; gas; 2026-08 | cubic feet
gas production in barrels of oil equivalent, August 2026 => refuse; gas; 2026-08 | heating value
oil price in naira in October 2026 => refuse; price-crude; 2026-10 | exchange rate
petrol imports in tonnes, October 2026 => refuse; petrol-imports; 2026-10 | density
crude oil production in barrels a day in December 2026 => refuse; crude; 2026-12 | not published yet
What is the value of crude oil production in dollars in June 2026? => no
How many trucks of petrol per day in October? => no
how many barrels of oil does Bonga produce a day => no
`;

export interface RatioQuestion {
  /** The heading above it. */
  about: string;
  question: string;
  /** The operation of an answer, or "refuse", "ask" or "no". With "gap" before it, a later one. */
  operation: string;
  measures: string[];
  /** As written. Undefined when the line says nothing about it. */
  months?: string;
  figures: string[];
  words: string[];
}

/** At a comma that is not inside brackets. */
const splitList = (text: string) => {
  const parts = [''];
  let depth = 0;
  for (const sign of text) {
    if (sign === '(') depth++;
    if (sign === ')') depth--;
    if (sign === ',' && depth === 0) parts.push('');
    else parts.push((parts.pop() ?? '') + sign);
  }
  return parts.map((part) => part.trim()).filter(Boolean);
};

let about = '';
export const ratioQuestions: RatioQuestion[] = list.split('\n').flatMap((line) => {
  if (line.startsWith('# ')) about = line.slice(2);
  const [question = '', rest] = line.split(' => ');
  if (rest === undefined) return [];
  const [answer = '', words = ''] = rest.split(' | ');
  const [operation = '', measures = '', months = '', figures = ''] = answer
    .split(';')
    .map((part) => part.trim());
  return [
    {
      about,
      question,
      operation,
      measures: splitList(measures),
      ...(months ? { months } : {}),
      figures: splitList(figures),
      words: splitList(words),
    },
  ];
});

/** The last month of each source on that date, and of a series that ends earlier than its source. */
const lastMonths: Record<string, string> = {
  oil: '2026-11',
  'nuprc-gas-production-status': '2026-08',
  'gas-shrinkage': '2026-06',
  'nmdpra-monthly-factsheet': '2026-11',
  'cbn-crude-oil-price': '2026-10',
  'nuprc-rig-disposition': '2026-03',
};

const lastMonthOf = ({ id, source }: { id: string; source: string }): string => {
  const month = lastMonths[id] ?? lastMonths[source];
  if (!month) throw new Error(`Add the last month of "${source}" to lastMonths`);
  return month;
};

const { data, now } = realContext;
const last = new Map(data.series.map((series) => [series.id, lastMonthOf(series)]));

/** The data of the site as it was then. */
export const ratioContext: Context = contextFor(
  {
    ...data,
    series: data.series.map((series) => ({
      ...series,
      observations: series.observations.filter(
        ({ period }) => period <= (last.get(series.id) as string),
      ),
    })),
  },
  now,
);

/** The same figures, read apart from the assistant. */
export const ratioFacts = factsUntil(
  fileURLToPath(new URL('../../data', import.meta.url)),
  (series) => last.get(series) as string,
);
