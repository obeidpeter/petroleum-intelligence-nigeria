// Questions about several months of one figure, with what a right answer says. The list was written
// before the intent, and each figure was worked out from data/ apart from the assistant. What stands
// here is the way to work it out, because new months arrive. The date is 2026-12-23.
//
//   question => what; measure; months
//
// What:
//   list                 the figure of each month
//   span                 the same, and the average, or for an amount the total. "span a month" has the
//                        average for an amount as well
//   max, min, both       the highest and the lowest month
//   place 2 highest      the second highest month
//   top 3 highest        the first three. With "all", every month in order
//   mean, per day        the average. "per day" is that of an average day, from a monthly amount
//   sum                  the total. A daily rate is multiplied by the days of each month first
//   gap                  the highest less the lowest
//   above 1700           the months above it, in the unit of the figure. "from" and "to" count a month
//                        that is equal, and "above average" is that of the same months
//   mean by quarter      one result for each. "best quarter by mean" is the highest of those that
//                        are complete, "place 2 quarter" the second highest of them, and "max by
//                        year" the highest month of each year
//   mean each            one result for each of the times that are named
//   place of 2026-06     where one month stands among the others
//   ask                  a question back
//   none                 none of the months has a figure, and the reply says so
//   no total             a figure that does not add up, and the reply says so
//   no                   anything but an answer
//
// Months: 2026, 2026-Q2, 2026-01..2026-08, 2026-06..latest, last 6, all, and several with "+".
// "2026 - 2026-01" leaves January out.
export const questions = {
  'Several months, and no calculation': `
    oil production in June and July 2026 => list; combined; 2026-06 + 2026-07
    June, July and August gas production => list; gas; 2026-06 + 2026-07 + 2026-08
    crude oil: january, march and may 2026 => list; crude; 2026-01 + 2026-03 + 2026-05
    What was crude output in Q1 2025? => span; crude; 2025-Q1
    show me oil production month by month for 2025 => span a month; combined; 2025
    monthly gas flaring in 2026 => span a month; gas-flared; 2026
    petrol imports from January to June 2026 => span; petrol-imports; 2026-01..2026-06
    Bonny Light price for the past 12 months => span; price-crude; last 12
    domestic gas sales since march => span; domestic; 2026-03..latest
    crude oil prodution for the last 3 months => span; crude; last 3
    oil production, last quarter of 2025 => span; combined; 2025-Q4
    wetin be oil production for April, May and June => list; combined; 2026-04 + 2026-05 + 2026-06
    gas export sales in Q3 2026 => span; gas-exports; 2026-Q3
    active rigs from October 2025 to March 2026 => span; rigs-active; 2025-10..2026-03
    oil and condensate production in 2023 => none; combined; 2023
    oil production in 2023 => span; crude-cbn; 2023
    crude oil from January to March 2027 => none; crude; 2027-01..2027-03
    gas shrinkage in Q4 2024 => none; gas-shrinkage; 2024-Q4
    oil production in 2026 except January => span; combined; 2026 - 2026-01
    crude production in 2024 and 2025 => mean each; crude; 2024 + 2025
    gas to power plants for every month of 2026 => span a month; gas-to-power; 2026
    Cooking gas imports H1 2026 => span; lpg-imports; 2026-01..2026-06
    monthly oil production => span a month; combined; last 12
    oil price in 2020 => span; price-crude; 2020
    first six months of 2025, oil production pls => span; combined; 2025-01..2025-06
    gas sold locally in the second quarter => span; domestic; 2026-Q2
    Nigeria crude oil output H2 2025 => span; crude; 2025-07..2025-12
    petrol stock days, July to September 2026 => span; petrol-stock-days; 2026-Q3
    oil production Jan 2026 - Mar 2026 => span; combined; 2026-Q1
    Show gas production since 2021 => span; gas; 2021-01..latest
    I need the crude oil figures for 2025 for my thesis => span; crude; 2025
    production in 2025 => ask
    and in Q2? => ask
    what about 2025 => ask
    oil production in Rivers State in 2025 => no
    how much oil did Shell produce in 2025 => no
    oil production between 5 June and 10 July 2026 => no
  `,

  'The highest and the lowest month': `
    Which month had the highest crude oil production in 2025? => max; crude; 2025
    what month did we pump the most oil in 2026 => max; combined; 2026
    lowest oil production since 2024 => min; combined; 2024-01..latest
    when was oil production highest => max; combined; all
    When did gas flaring peak? => max; gas-flared; all
    when was crude oil production at its lowest? => min; crude-cbn; all
    higest gas prodution month in 2025 => max; gas; 2025
    peak gas exports last year => max; gas-exports; 2025
    highest oil price ever => max; price-crude; all
    lowest oil price since 2020 => min; price-crude; 2020-01..latest
    What was the cheapest month for crude oil price in 2025? => min; price-crude; 2025
    most active rigs in 2025 => max; rigs-active; 2025
    fewest months => no
    lowest diesel imports in 2026 => min; diesel-imports; 2026
    which month petrol supply high pass for 2026 => max; petrol-supply; 2026
    worst month for oil production in the first half of 2026 => min; combined; 2026-01..2026-06
    best month for domestic gas sales in Q2 2026 => max; domestic; 2026-Q2
    in 2026, which month was crude production lowest => min; crude; 2026
    highest petrol stock => max; petrol-stock-days; all
    highest and lowest oil production in 2026 => both; combined; 2026
    What were the best and worst months for crude oil in 2025? => both; crude; 2025
    highest oil production in 2026 excluding June => max; combined; 2026 - 2026-06
    highest crude oil production in the last six months => max; crude; last 6
    record gas production => max; gas; all
    What is the lowest number of active rigs since January 2025? => min; rigs-active; 2025-01..latest
    maximum flaring rate in 2025 => max; gas-flared-share; 2025
    highest condensate production in 2026 => max; condensate; 2026
    highest oil and condensate production in 2023 => none; combined; 2023
    highest oil production in 2023 => max; crude-cbn; 2023
    highest month in 2026 => ask
    What was the highest petrol month in 2026? => ask
    highest oil production in June 2026 => no
    Which state had the highest oil production in 2026? => no
    highest daily oil production in 2026 => max; combined; 2026
    Which day had the highest oil production in 2026? => no
    why was oil production highest in June 2026 => no
  `,

  'A place, and the first few': `
    second highest month for crude oil in 2026 => place 2 highest; crude; 2026
    2nd lowest month for oil production => place 2 lowest; combined; all
    third best month for gas production in 2025 => place 3 highest; gas; 2025
    the month with the second highest oil price in 2026 => place 2 highest; price-crude; 2026
    fourth highest gas export month in 2025 => place 4 highest; gas-exports; 2025
    second lowest petrol supply month this year => place 2 lowest; petrol-supply; 2026
    second highest month for active rigs => place 2 highest; rigs-active; all
    third highest month for active rigs => place 3 highest; rigs-active; all
    top 3 months for crude oil in 2025 => top 3 highest; crude; 2025
    top five months for gas production since 2021 => top 5 highest; gas; 2021-01..latest
    the three worst months for oil production in 2026 => top 3 lowest; combined; 2026
    bottom 3 months for domestic gas sales in 2025 => top 3 lowest; domestic; 2025
    Which two months had the highest gas flaring in 2025? => top 2 highest; gas-flared; 2025
    the two highest months for active rigs => top 2 highest; rigs-active; all
    the 3 highest months for active rigs => top 3 highest; rigs-active; all
    five lowest oil prices => top 5 lowest; price-crude; all
    lowest four months for diesel imports => top 4 lowest; diesel-imports; all
    top ten months for oil production => top 10 highest; combined; all
    rank the months of 2026 by oil production => top all highest; combined; 2026
    rank crude oil production in Q1 and Q2 2026 by month => top all highest; crude; 2026-01..2026-06
    crude oil production by month in 2025 from lowest to highest => top all lowest; crude; 2025
    ranking of gas production by month in 2026 => top all highest; gas; 2026
    which months had the highest oil production in 2026 => top 3 highest; combined; 2026
    which months had the lowest gas production => top 3 lowest; gas; all
    top 3 oil months not counting 2026 => top 3 highest; combined; all - 2026
    top 3 months in the last six months for crude oil => top 3 highest; crude; last 6
    sort oil production by month, lowest first, 2026 => top all lowest; combined; 2026
    twentieth highest month for oil in 2026 => no
    second highest month in 2026 => ask
    top 3 oil producing states => no
    top 20 months for crude in 2026 => top 20 highest; crude; 2026
    second highest oil and condensate production in 2023 => none; combined; 2023
    second highest quarter for gas in 2025 => place 2 quarter by sum; gas; 2025
  `,

  'An average': `
    average oil production in 2025 => mean; combined; 2025
    avg crude 2026 => mean; crude; 2026
    What was the mean domestic gas sales figure in 2025? => mean; domestic; 2025
    average oil price in 2026 => mean; price-crude; 2026
    whats the avrage crude oil production this year => mean; crude; 2026
    on average how much gas do we flare every month in 2026 => mean; gas-flared; 2026
    average gas production per day in 2025 => per day; gas; 2025
    average daily gas exports in 2026 => per day; gas-exports; 2026
    average number of active rigs in 2025 => mean; rigs-active; 2025
    average crude oil production => mean; crude; all
    average petrol imports in the first quarter of 2026 => mean; petrol-imports; 2026-Q1
    average petrol stock in the last three months => mean; petrol-stock-days; last 3
    average of oil production for June, July and August 2026 => mean; combined; 2026-06 + 2026-07 + 2026-08
    monthly average of crude oil production in 2025 => mean; crude; 2025
    average oil production in 2026 without February => mean; combined; 2026 - 2026-02
    average oil production in 2024 and 2025 => mean each; combined; 2024 + 2025
    average oil price for 2024, 2025 and 2026 => mean each; price-crude; 2024 + 2025 + 2026
    average oil production by quarter in 2025 => mean by quarter; combined; 2025
    average crude price per year since 2020 => mean by year; price-crude; 2020-01..latest
    average condensate production in 2025 => mean; condensate; 2025
    average cooking gas supply from January to June 2026 => mean; lpg-supply; 2026-01..2026-06
    average oil production in June 2026 => mean; combined; 2026-06
    average gas production in June 2026 => per day; gas; 2026-06
    average oil and condensate production in 2022 => none; combined; 2022
    average oil production in 2022 => mean; crude-cbn; 2022
    average oil production for January 2027 => none; combined; 2027-01
    average in 2025 => ask
    average petrol in 2026 => ask
    average oil production per state in 2025 => no
    average oil price of Brent in 2026 => no
    average salary in the oil industry in 2025 => no
    What does average mean for oil production => no
    crude oil average, October 2025 to March 2026 => mean; crude; 2025-10..2026-03
    average gas production in Q3 2026 => mean; gas; 2026-Q3
  `,

  'A total': `
    total gas production in 2025 => sum; gas; 2025
    Total oil produced in 2025 => sum; combined; 2025
    how much oil did Nigeria produce in 2025 => sum; combined; 2025
    how much crude did we produce between March and May 2026 => sum; crude; 2026-03..2026-05
    How much gas was exported in 2025? => sum; gas-exports; 2025
    how much gas was flared last year => sum; gas-flared; 2025
    how many barrels of oil did we produce last year => sum; combined; 2025
    sum of domestic gas sales for Q1 2026 => sum; domestic; 2026-Q1
    Add up gas flared in January, February and March 2026 => sum; gas-flared; 2026-01 + 2026-02 + 2026-03
    cumulative crude oil production in 2026 => sum; crude; 2026
    total petrol imports in 2025 => sum; petrol-imports; 2025
    total cooking gas supply in the first half of 2026 => sum; lpg-supply; 2026-01..2026-06
    gas flared in 2025, all together => sum; gas-flared; 2025
    total gas to power in 2026 => sum; gas-to-power; 2026
    gas production by year => sum by year; gas; all
    total gas production per quarter in 2025 => sum by quarter; gas; 2025
    annual gas flaring since 2021 => sum by year; gas-flared; 2021-01..latest
    annual oil production => mean by year; combined; all
    total gas production in 2024 and 2025 => sum each; gas; 2024 + 2025
    total domestic gas sales in 2026 excluding January => sum; domestic; 2026 - 2026-01
    total oil production since January 2024 => sum; combined; 2024-01..latest
    crude oil production in June 2026 in total => sum; crude; 2026-06
    total oil price in 2025 => no total; price-crude; 2025
    total active rigs in 2025 => no total; rigs-active; 2025
    total petrol stock days in 2026 => no total; petrol-stock-days; 2026
    total gas production in 2020 => none; gas; 2020
    total oil production => ask
    total in 2025 => ask
    total gas exports => ask
    how much gas did we sell to Ghana in 2025 => no
    how much money did oil make in 2025 => no
    how much gas did NNPC produce in 2025 => no
    total gas production in Q3 2026 => sum; gas; 2026-Q3
  `,

  'From the lowest to the highest': `
    gap between the highest and lowest oil production months in 2025 => gap; combined; 2025
    What is the difference between the best and the worst month for gas production in 2025? => gap; gas; 2025
    range of crude oil production in 2026 => gap; crude; 2026
    what's the spread between highest and lowest oil price in 2026 => gap; price-crude; 2026
    the gap between the lowest and the highest month for gas exports => gap; gas-exports; all
    difference between highest and lowest active rigs in 2025 => gap; rigs-active; 2025
    range of petrol imports in 2025 => gap; petrol-imports; 2025
    crude oil production range, Q2 2026 => gap; crude; 2026-Q2
    What is the range of domestic gas sales from January to June 2026? => gap; domestic; 2026-01..2026-06
    gap between highest and lowest flaring rate in 2025 => gap; gas-flared-share; 2025
    how big is the gap between the highest and lowest crude oil month this year => gap; crude; 2026
    difference between peak and lowest oil production since 2024 => gap; combined; 2024-01..latest
    range of oil and condensate production in 2023 => none; combined; 2023
    gap between the highest and lowest month in 2025 => ask
    range of gas production in the last 12 months => gap; gas; last 12
    price range of a filling station => no
    range of diesel supply in 2026 => gap; diesel-supply; 2026
    range of petrol stock days in 2025 => gap; petrol-stock-days; 2025
    gap between highest and lowest oil production in the Niger Delta in 2025 => no
    difference between the highest and lowest cooking gas supply in 2025 => gap; lpg-supply; 2025
    range of the oil price in 2020 => gap; price-crude; 2020
    spread of crude oil production in 2025 => gap; crude; 2025
    lowest to highest gap in gas flared, 2025 => no
    What is the gap between the highest and lowest oil production months in June 2026? => no
    range of condensate production in 2025 => gap; condensate; 2025
    gas production range in 2024 and 2025 => gap; gas; 2024 + 2025
    between January and August 2026, what is the gap between the highest and lowest gas production => gap; gas; 2026-01..2026-08
    how wide is the gap between the highest and lowest petrol supply in 2026 => gap; petrol-supply; 2026
    What was the gap between highest and lowest crude production excluding February 2026, in 2026 => gap; crude; 2026 - 2026-02
    difference between the highest and the lowest diesel imports in 2026 => gap; diesel-imports; 2026
  `,

  'Months above or below a figure': `
    How many months were above 1.7 million barrels a day in 2026 for oil production? => above 1700; combined; 2026
    how many months in 2026 was crude above 1.5 mb/d => above 1500; crude; 2026
    which months had oil production above 1700 kb/d => above 1700; combined; all
    Has oil production ever reached 1.8 million barrels a day? => from 1800; combined; all
    Did crude oil stay above 1,400 kb/d in every month of 2026? => above 1400; crude; 2026
    did oil production exceed 1.75 million barrels per day in 2025 => above 1750; combined; 2025
    how many months in 2025 was oil production at least 1.6 million barrels a day => from 1600; combined; 2025
    in how many months of 2025 did gas flaring exceed 18 Bscf => above 18000; gas-flared; 2025
    months when the oil price was above $120 => above 120; price-crude; all
    how many months was the oil price below $50 => below 50; price-crude; all
    How many times did crude oil pass 1.5 million barrels a day in 2026? => above 1500; crude; 2026
    was oil production below 1.6 million barrels a day in May 2026 => below 1600; combined; 2026-05
    did oil production pass 1.7 million barrels a day in June 2026 => above 1700; combined; 2026-06
    Which months were below average for gas production in 2025? => below average; gas; 2025
    how many months were above average for crude in 2026 => above average; crude; 2026
    how many months had more than 40 active rigs => above 40; rigs-active; all
    months in 2025 with fewer than 40 active rigs => below 40; rigs-active; 2025
    in which months was petrol stock under 20 days in 2026 => below 20; petrol-stock-days; 2026
    how many months in 2026 was gas production above 7.8 Bscf per day => above 7800 a day; gas; 2026
    months with more than 1,700 kb/d of oil since June 2026 => above 1700; combined; 2026-06..latest
    did oil production go below 1.5 million barrels a day in 2026 => below 1500; combined; 2026
    how often was crude oil above 1,500 kb/d in 2026 => above 1500; crude; 2026
    has oil production ever hit 2 million barrels a day => from 2000; combined; all
    how many months in 2023 was oil production above 1.5 million barrels a day => none; combined; 2023
    how many months was the flaring rate above 8% in 2025 => above 8; gas-flared-share; 2025
    how many months were above 1.7 million barrels a day in 2025 => ask
    how many states produce more than 100,000 barrels a day => no
    how many months were petrol imports above 30 million litres a day in 2025 => above 30; petrol-imports; 2025
    how many months had oil production over 5 billion naira in 2025 => no
    how many months in 2025 was crude above 1,500 => above 1500; crude; 2025
    how many months was gas production above 5 => no
    not less than 1.7 million barrels a day, which months of 2026 for oil production => from 1700; combined; 2026
    Was crude oil production at most 1.4 million barrels a day in any month of 2026? => to 1400; crude; 2026
  `,

  'Quarters and years': `
    gas production by quarter in 2025 => sum by quarter; gas; 2025
    oil production by quarter in 2026 => mean by quarter; combined; 2026
    quarterly crude oil production since 2024 => mean by quarter; crude; 2024-01..latest
    yearly gas exports => sum by year; gas-exports; all
    oil price per year => mean by year; price-crude; all
    Which quarter had the highest gas production in 2025? => best quarter by sum; gas; 2025
    best quarter for crude oil in 2026 => best quarter by mean; crude; 2026
    which quarter of 2025 had the lowest oil production => worst quarter by mean; combined; 2025
    which year had the highest oil price => best year by mean; price-crude; all
    which year had the most gas flaring => best year by sum; gas-flared; all
    which year was gas production lowest => worst year by sum; gas; all
    which year had the highest crude oil production => best year by mean; crude; all
    highest month of each year for crude oil => max by year; crude; all
    lowest month in each quarter of 2025 for oil production => min by quarter; combined; 2025
    average gas production by year => mean by year; gas; all
    average active rigs per quarter in 2025 => mean by quarter; rigs-active; 2025
    total oil production by year => sum by year; combined; all
    Which of Q1, Q2 and Q3 2026 had the highest average oil production? => best of by mean; combined; 2026-Q1 + 2026-Q2 + 2026-Q3
    which of 2024 and 2025 had the highest oil production => best of by mean; combined; 2024 + 2025
    Which of the years 2024 and 2025 had the highest gas production => best of by sum; gas; 2024 + 2025
    is 2025 the best year for oil production => no
    annual gas production in 2025 => sum; gas; 2025
    best quarter in Q2 2026 for gas => no
    total gas flared for Q1 2026 and Q2 2026 => sum each; gas-flared; 2026-Q1 + 2026-Q2
    average crude oil for the first half of 2025 and the first half of 2026 => mean each; crude; 2025-01..2025-06 + 2026-01..2026-06
    domestic gas sales in Q1 and Q2 2026 => sum each; domestic; 2026-Q1 + 2026-Q2
    worst quarter for gas exports since 2021 => worst quarter by sum; gas-exports; 2021-01..latest
    annual gas production in 2026 => sum; gas; 2026
    annual oil production in 2025 => sum; combined; 2025
    annual oil price since 2015 => mean by year; price-crude; 2015-01..latest
    gas flared per quarter, 2026 => sum by quarter; gas-flared; 2026
    oil and condensate production by quarter in 2023 => none; combined; 2023
    best quarter in 2025 => ask
    was June 2026 the highest month for oil production => place of 2026-06 highest; combined; all
    Was August the best month for gas in 2026? => place of 2026-08 highest; gas; 2026
    is November 2026 the highest month this year for crude oil => place of 2026-11 highest; crude; 2026
    quarterly permits report => no
    which quarter should I start my business => no
    average petrol consumption by quarter in 2026 => mean by quarter; petrol-consumption; 2026
  `,
};
