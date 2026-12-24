// What words ask for a calculation, and which one. The lists were written before the tagger. Each
// line has a question, and after "=>" the operations in it with the words they are made of. "-" means
// that nothing is worked out. About half of the lines are there because they are easy to get wrong.
import assert from 'node:assert/strict';
import test from 'node:test';
import { realContext, tagged } from '../../../fixtures/assistant.ts';
import { sayOperation } from '../../../fixtures/operations.ts';

const read = (text: string, context?: typeof realContext) =>
  tagged(text, 'operation', context)
    .map((span) => `${sayOperation(span.value)} <${span.surface.toLowerCase()}>`)
    .join('; ') || '-';

/** Checks a list with the made-up data, which has many measures, and with the data of the site. */
function check(list: string) {
  const lines = list.split('\n').filter((line) => line.trim());
  const wrong = lines.flatMap((line) => {
    const [text = '', expected = ''] = line.split('=>').map((part) => part.trim());
    return [undefined, realContext]
      .map((context) => read(text, context))
      .filter((found) => found !== expected)
      .map((found) => `${text}\n    expected ${expected}\n    found    ${found}`);
  });
  assert.deepEqual([...new Set(wrong)], [], `${wrong.length} lines`);
}

test('the highest and the lowest month', () => {
  check(`
    which month had the highest oil production => max <which month had highest>
    in what month was crude oil the lowest => min <what month lowest>
    What was the highest oil production month in 2026? => max <highest month>
    the month with the highest gas sales => max <month with highest>
    what was peak crude output => max <peak>
    when did oil production peak => max <peak>
    oil production peaked in which month => max <peaked which month>
    crude oil production at its peak => max <at its peak>
    best month for domestic gas sales => max <best month>
    worst month for gas production this year => min <worst month>
    which month did Nigeria produce the most oil => max <which month most>
    the month with the least gas production => min <month with least>
    smallest monthly gas production => min <smallest monthly>
    maximum crude oil production in 2026 => max <maximum>
    min oil production 2026 => min <min>
    record crude output => max <record>
    record gas production => max <record>
    most gas exports => max <most>
    top 3 highest months for gas => rank 3 highest <top 3 highest months>
    5 worst months for oil production => rank 5 lowest <5 worst months>
    record low oil production => min <record low>
    What is the record for oil production? => max <record>
    all-time high for gas production => max <all-time high>
    how low did crude production go in 2026 => min <how low go>
    how high did oil production get this year => max <how high get>
    highest and lowest oil production in 2026 => max <highest>; min <lowest>
    the high and the low for crude in 2026 => max <high>; min <low>
    cheapest month for crude => min <cheapest month>
    which month high pass for oil production => max <which month high pass>
    which month dem produce oil pass => max <which month pass>
    which month gas production low pass => min <which month low pass>
    highest oil ever => max <highest>
    lowest oil on record => min <lowest>
    second quarter highest oil production => max <highest>
    highest gas sales in the last three months => max <highest>
    Which month was highest for oil and for gas in 2026? => max <which month highest>
    which route is the most expensive to start => max <most expensive>
    which business route needs the least capital => min <least>
    the largest refinery in Nigeria => max <largest>
  `);
});

test('words that look like the highest or the lowest and are not', () => {
  check(`
    most recent oil production figure => -
    the most recent month of gas production => -
    most of the gas production is flared => -
    most Nigerians use cooking gas => -
    oil production on record => -
    how much oil did Nigeria record in June => -
    oil production records => -
    show me the record for Bonga => -
    translate the restricted test record => -
    what is the best way to start a gas business => -
    can I top up my cooking gas cylinder => -
    on top of oil production => -
    what is the minimum distance between two filling stations => -
    minimum capital for a gas business => -
    What does peak shaving gas mean => -
    high pressure gas cylinder => -
    low pour fuel oil => -
    Why was oil production low in February => unsupported <low>
    is oil production high now => unsupported <high>
  `);
});

test('the best quarter or year is not the best month', () => {
  check(`
    which quarter had the highest gas production => list by quarter <which quarter>; max <highest>
    best year for oil production => max <best>; list by year <year>
    rank the quarters of 2025 by oil production => rank highest <rank>; list by quarter <quarters>
    rank the years by gas flared => rank highest <rank>; list by year <years by>
    which year had the lowest gas sales => list by year <which year>; min <lowest>
    highest gas production year => max <highest>; list by year <year>
    Which of Q1, Q2 and Q3 2026 had the highest average oil production? => max <highest>; mean <average>
    which month of the year was oil production highest => max <which month highest>
  `);
});

test('the second highest, the top three and the whole ranking', () => {
  check(`
    second highest month for crude => rank place 2 highest <second highest month>
    2nd highest gas month 2026 => rank place 2 highest <2nd highest month>
    third lowest crude oil month in 2026 => rank place 3 lowest <third lowest month>
    second best month for gas sales => rank place 2 highest <second best month>
    the month with the second highest oil production => rank place 2 highest <month with second highest>
    Top three months for oil production in 2026 => rank 3 highest <top three months>
    top 5 gas production months => rank 5 highest <top 5 months>
    Which two months had the lowest gas production in 2026? => rank 2 lowest <which two months had lowest>
    the three highest months for crude => rank 3 highest <three highest months>
    the highest three months for crude => rank 3 highest <highest three months>
    bottom three months for oil => rank 3 lowest <bottom three months>
    five worst months for gas production => rank 5 lowest <five worst months>
    top 3 and bottom 3 months for crude => rank 3 highest <top 3>; rank 3 lowest <bottom 3 months>
    which months had the highest oil production => rank highest <which months had highest>
    rank the months by oil production => rank highest <rank months by>
    Rank the top three months for oil => rank 3 highest <rank top three months>
    ranking of oil production by month in 2026 => rank highest <ranking by month>
    monthly crude production from highest to lowest => rank highest <monthly from highest to lowest>
    sort crude production by month, lowest first => rank lowest <sort by month, lowest first>
    arrange the months by gas production => rank highest <arrange months by>
    highest 3-month average of crude => max <highest>; mean <average>
    top month for gas => max <top month>
    top oil producing month => max <top month>
    second biggest drop in oil production => unsupported <second biggest drop>
  `);
});

test('averages', () => {
  check(`
    average oil production in 2026 => mean <average>
    avg oil production 2026 => mean <avg>
    Mean domestic gas sales in Q2 2026 => mean <mean>
    what's the mean of crude oil production => mean <mean>
    On average, how much gas are we selling inside Nigeria every month this year? => mean <on average every month>
    average monthly gas production => mean <average monthly>
    monthly average of crude production => mean <monthly average>
    average crude oil production per month => mean <average per month>
    average daily oil production in June => mean <average>
    crude oil production averaged how much in 2026 => mean <averaged>
    how much did crude oil production average in 2026 => mean <average>
    average oil and average gas production in 2026 => mean <average>; mean <average>
    quarterly average oil production in 2026 => list by quarter <quarterly>; mean <average>
    average gas production by year => mean <average>; list by year <by year>
    typical monthly crude production => list by month <monthly>
    What does average mean? => mean <average>
    do you mean gas production => -
    what do you mean by gas production => -
    I mean crude oil production => -
    what does it mean when a figure is provisional => -
    does that mean gas production fell => difference down <fell>
  `);
});

test('totals', () => {
  check(`
    total oil produced in 2026 so far => sum <total>
    How much gas has Nigeria produced in total this year? => sum <in total>
    Sum of domestic gas sales Jan-Aug => sum <sum>
    Add up oil production for April, May and June 2026 => sum <add up>
    sum up gas sales for the first quarter => sum <sum up>
    cumulative gas production => sum <cumulative>
    gas production altogether in 2026 => sum <altogether>
    all together how much gas did we sell => sum <all together>
    running total of gas sales => sum <running total>
    overall gas production in 2026 => sum <overall>
    how much be everything join for gas sales => sum <everything join>
    Total's oil production => -
    how much did Total produce in June => -
    exports as a proportion of total gas sales => share <as proportion>
    TotalEnergies oil production => -
    sum up the Petroleum Industry Act for me => -
    can I add gas to my filling station => -
    total change in oil production from January to June => difference <total change>
    average of the top three months for crude => unsupported <average of top three months>
    total of the two highest months of gas production => unsupported <total of two highest months>
  `);
});

test('a change, and by how much', () => {
  check(`
    How did crude oil change between January and November? => difference <how change>
    by how much did gas production fall => difference down <by how much fall>
    How much did oil production fall between October and November 2026? => difference down <how much fall>
    did oil production rise in November => difference up <rise>
    has crude output gone up since June => difference up <gone up>
    did crude come down in August => difference down <come down>
    did gas production go up or down in july => difference <go up or down>
    march oil production up or down versus feb? => difference <up or down>; compare <versus>
    is crude production up on last month => difference up <up on>
    crude is down by how much => difference down <down by how much>
    decrease in oil in october? => difference down <decrease>
    the increase or decrease in gas sales in June => difference <increase or decrease>
    What is the delta between June and July oil production? => difference <delta>
    what is the gap between combined liquids and crude oil => difference <gap>
    difference between crude and condensate production in November => difference <difference>
    reduction in gas production => difference down <reduction>
    How much higher was domestic gas in May than in February 2026? => difference up <how much higher than>
    how much more gas did we produce in June than in May => difference up <how much more than>
    how far below the average was gas in February => difference down <how far below>; mean <average>
    how far below the 2025 average was crude in September => difference down <how far below>; mean <average>
    total liquids in June was how much lower than in May => sum <total>; difference down <how much lower than>
    oil production don drop since June => difference down <don drop>
    Our oil production, e don go up or e don come down since January? => difference <e don go up or e don come down>
    how much crude take drop from June to August => difference down <how much take drop>
    crude oil ↓ June 2026 => -
    what changed => difference <changed>
  `);
});

test('a change against the month or the year before, and in percent', () => {
  check(`
    Month-on-month change in domestic gas sales => difference month-before <month-on-month change>
    m/m crude oil production => difference month-before <m/m>
    MoM growth in gas sales => difference up month-before <mom growth>
    monthly change in crude production => difference month-before <monthly change>
    monthly percentage change in crude for 2026 => difference month-before percent <monthly percentage change>
    Year-on-year change in gas production for August 2026 => difference year-before <year-on-year change>
    yoy gas production growth => difference up year-before <yoy growth>
    gas production in August, year over year => difference year-before <year over year>
    By what percentage did gas production change from June to July 2026? => difference percent <by what percentage change>
    What was the percentage increase in crude output from February to March 2026? => difference up percent <percentage increase>
    what percent did oil production fall in June => difference down percent <what percent fall>
    how much did oil production change in percent => difference percent <how much change in percent>
    % change in gas sales => difference percent <% change>
    growth rate of gas production => difference up percent <growth rate>
    rate of decline in crude production => difference down percent <rate of decline>
    By how many thousand barrels per day did liquids change from February to June, and what is that in percent? => difference percent <by how many change in percent>
  `);
});

test('the month with the largest change is not the highest month', () => {
  check(`
    which month had the biggest drop in oil production => largest-change down <which month had biggest drop>
    when did oil production grow the most => largest-change up <grow most>
    in which month did crude fall most => largest-change down <which month fall most>
    largest month-on-month increase in gas sales => largest-change up month-before <largest month-on-month increase>
    biggest change in gas sales => largest-change <biggest change>
    biggest percentage drop in petrol imports => largest-change down percent <biggest percentage drop>
    steepest fall in crude production => largest-change down <steepest fall>
    highest growth in gas production => largest-change up <highest growth>
    average monthly change in crude production => unsupported <average monthly change>
    average growth of gas sales => unsupported <average growth>
  `);
});

test('the gap between the highest and the lowest', () => {
  check(`
    What is the gap between the highest and lowest oil production months in 2026? => range <gap highest lowest months>
    difference between the highest and the lowest month for gas => range <difference highest lowest month>
    difference between maximum and minimum crude production => range <difference maximum minimum>
    range of crude production in 2026 => range <range>
    what range did gas sales move in => range <range>
    how do I find a wide range of gas cylinders => -
    What does the working capital range for LPG distribution assume? => -
  `);
});

test('words for a change that are about something else', () => {
  check(`
    how do I change my licence => -
    change of ownership of a filling station => -
    can I change the name on my permit => -
    which regulator does LPG fall under => -
    how do I set up a gas plant => -
    who cleans up a sabotage spill => -
    is the pump shut down => -
    what is up with the website => -
    show me oil fields in Delta => -
    Niger Delta oil production => -
    gas production in Delta State => -
    can I drop my documents at the office => -
    how do I grow my LPG business => -
    down payment for a petrol tanker => -
    climate change => -
  `);
});

test('a trend and a chart', () => {
  check(`
    Trend in domestic gas sales in 2026 => trend <trend>
    monthly trend of crude production => trend <monthly trend>
    Is oil production rising or falling? => trend <rising or falling>
    Is domestic gas sales going up or down? => trend <going up or down>
    is gas production still falling => trend down <falling>
    oil production dey go up? => trend up <dey go up>
    How has gas production moved this year? => trend <how moved>
    how is oil production doing => trend <how doing>
    how has crude performed since January => trend <how performed>
    how did crude oil production move in July => trend <how move>
    Did oil production recover after February 2026? => trend up <recover>
    is oil production stable => trend <stable>
    is gas flaring getting worse? => trend up <getting worse>
    is crude oil getting any better => -
    trending direction of crude oil production => trend <trending direction of>
    crude production over time => trend <over time>
    Oil production over the last 12 months => -
    Show me a chart of oil production for the year => trend chart <chart>
    graph of crude production in 2026 pls => trend chart <graph>
    Plot crude oil from June to November 2026 => trend chart <plot>
    visualise crude oil production for 2026 => trend chart <visualise>
    draw a line graph of gas sales => trend chart <draw line graph>
    trend chart for crude production => trend chart <trend chart>
    I want to buy a plot for a gas station => -
    plot of land for a filling station => -
    is there a flat fee for the gas licence => -
  `);
});

test('a comparison', () => {
  check(`
    percentage change in crude in June, and how does that compare with the change in gas => difference percent <percentage change>; compare <how compare with>; difference <change>
    Compare oil production in February and June 2026 => compare <compare>
    june vs july oil => compare <vs>
    What was domestic gas sales in August 2026 compared to January? => compare <compared to>
    comparison of June and July crude => compare <comparison>
    Was oil production in June higher than in May? => compare up <higher than>
    Oil production June vs November which is higher? => compare up <vs which higher>
    june or november, which one is lower for crude => compare down <which one lower>
    is crude in June less than in May => compare down <less than>
    How did oil production in November compare with October => compare <how compare with>
    crude production in June against May => compare <against>
    oil in June against oil in May => compare <against>
    domestic gas sales in H1 2026 against H2 2025 => compare <against>
    gas sales in June relative to May => compare <relative to>
    Compare crude oil with condensate in June => compare <compare with>
    compare June oil production against May => compare <compare against>
    Compare January to March oil production => compare <compare to>
    compare gas to power in June and July => compare <compare>
    compare gas to power in June to July => compare <compare to>
    compare gas production from June to August => compare <compare>
    gas sales for June pass May? => compare up <pass>
    was June above average for crude oil production => compare up <above>; mean <average>
    was crude production in June better than in May => compare up <better than>
    Which cost less to start, gas software or engine oil distribution? => compare down <which less>
    is LPG distribution or oilfield maintenance cheaper to start => compare down <cheaper>
    tell me more about oil production => -
    more information on gas production => -
    more or less => -
    crude rather than gas => -
    how do I protect my gas plant against fire => -
    crude production more than doubled => ratio <more than doubled>
  `);
});

test('months above or below a figure', () => {
  check(`
    how many months was oil production above 1.7 million barrels a day => threshold above 1.7 million barrels a day <how many months above 1.7 million barrels a day>
    which months were above 1,700 kb/d for oil production => threshold above 1700 thousand barrels a day <which months above 1,700 kb/d>
    Did crude production stay above 1,500 kb/d in every month => threshold above 1500 thousand barrels a day <stay above 1,500 kb/d every month>
    how often did gas production exceed 230,000 MMSCF => threshold above 230000 MMSCF <how often exceed 230,000 mmscf>
    number of months with crude oil over 1.6mbpd => threshold above 1.6 million barrels a day <number of months with over 1.6mbpd>
    did oil production ever fall below 1.5m b/d => threshold below 1.5 million barrels a day <fall below 1.5m b/d>
    did oil production reach 2 million barrels per day in 2026 => threshold above or equal 2 million barrels a day <reach 2 million barrels per day>
    oil production pass 1.7 million barrels in how many months => threshold above 1.7 million barrels <pass 1.7 million barrels how many months>
    months when crude production was at least 1600 => threshold above or equal 1600 <months when at least 1600>
    months with no more than 1600 kb/d of crude production => threshold below or equal 1600 thousand barrels a day <months with no more than 1600 kb/d>
    crude production not less than 1.6 million => threshold above or equal 1600000 <not less than 1.6 million>
    Which months were below average for gas production => threshold below average <which months below average>
    how many months were higher than the average for crude production => threshold above average <how many months higher than average>
    at least 3 months of gas production => unsupported <at least>
    at most five months of oil production => unsupported <at most>
    In which month was the oil price above $80? => threshold above 80 US$ <which month above $80>
    how many months was crude oil above $100 a barrel => threshold above 100 US$/barrel <how many months above $100 a barrel>
    Which months had more than 40 rigs? => threshold above 40 <which months had more than 40>
    months with more than 1,700 kb/d in 2026 => threshold above 1700 thousand barrels a day <months with more than 1,700 kb/d>
    how many months to get more than 5 litres => -
    a loan of more than 5 million in 6 months => -
    how many months was the flaring rate above 8% => threshold above 8 % <how many months above 8%>
    were there fewer than 30 active rigs in June => threshold below 30 <fewer than 30>
    Was the petrol stock below 20 days in June? => threshold below 20 days <below 20 days>
    crude production fell for over 6 months => difference down <fell>
    is the capital for gas over $5000 => -
    I keep more than 500 kg of cooking gas => -
    I have over 3,000 gas customers => -
    can I start a filling station under 5 million naira => -
    what is the royalty under the PIA => -
    a gas plant above 10 tonnes => -
  `);
});

test('shares and ratios', () => {
  check(`
    crude oil as a percentage of liquids => share <as percentage>
    share of oil => share <share>
    oil in June => -
    What percentage of oil and condensate was crude oil only in June 2026? => share <what percentage>
    crude oil production in June 2026 as a percentage => share <as percentage>
    please share the oil production => -
    can you share gas production with me => -
    when is the NNPC IPO and how much is one share => -
    I want to buy a share in an oil company => -
    what is the 0.5% levy on petroleum products => -
    ratio of domestic gas sales to gas production => ratio <ratio>
    how many times higher is gas production than domestic gas sales => ratio up <how many times higher than>
    did gas production double since 2021 => ratio <double>
    gas production is twice what it was => ratio <twice>
  `);
});

test('one result for each month, quarter or year', () => {
  check(`
    Show oil production by month for 2026 => list by month <by month>
    month-by-month crude production => list by month <month-by-month>
    monthly gas production from January to August => list by month <monthly>
    oil production for each month of 2026 => list by month <each month>
    oil production in every month of 2026 => list by month <every month>
    how much oil do we produce per month => list by month <per month>
    monthly crude figures => list by month <monthly>
    the monthly 2024 oil figures => list by month <monthly>
    Annual gas production in 2026 => list by year <annual>
    how much gas do we produce a year => list by year <a year>
    yearly crude production since 2020 => list by year <yearly>
    domestic gas sales by quarter => list by quarter <by quarter>
    list crude production from January to June => list <list>
    a table of crude production by month => list by month <table by month>
    List all pipelines => list <list>
    list of refineries on your map => list <list>
    when is the monthly royalty return due => -
    annual royalty return deadline => -
    is condensate in the annual report => -
    how much is the licence fee per year => -
    yearly renewal of a gas plant licence => -
    oil production in the month of June => -
  `);
});

test('what something is made up of', () => {
  check(`
    breakdown of gas production in August => parts <breakdown>
    What is gas utilised made up of? => parts <made up of>
    Break down November 2026 oil production by operator => parts <break down>
    gas production broken down by use => parts <broken down>
    breakdown of crude production by month => list by month <breakdown by month>
    my pump broke down => -
  `);
});

test('a calculation that the site does not offer is marked as such', () => {
  check(`
    What was the median oil production? => unsupported <median>
    median oil => unsupported <median>
    What is the standard deviation of oil production in 2026? => unsupported <standard deviation>
    variance of crude production => unsupported <variance>
    how volatile is gas production => unsupported <volatile>
    correlation between oil and gas production => unsupported <correlation>
    is gas production correlated with oil production => unsupported <correlated>
    3-month moving average of crude production => unsupported <moving average>
    rolling average of gas sales => unsupported <rolling average>
    compound annual growth rate of gas production => unsupported <compound annual growth rate>
    CAGR of gas production => unsupported <cagr>
    annualised crude production => unsupported <annualised>
    90th percentile of oil production => unsupported <percentile>
    Forecast oil production for 2027 => unsupported <forecast>
    what is the predicted oil production => unsupported <predicted>
    projection of gas production => unsupported <projection>
    seasonally adjusted gas production => unsupported <seasonally adjusted>
    index of oil production => unsupported <index>
    mode of oil production => unsupported <mode>
    what is the mode of payment for the licence fee => -
  `);
});

test('a second list, written after the tagger', () => {
  check(`
    by how many percent did oil production rise in March => difference up percent <by how many percent rise>
    how big was the drop in crude production in June => difference down <how big drop>
    how large is the gap between crude oil and condensate => difference <how large gap>
    July crude production minus June crude production => difference <minus>
    crude oil production July 2026 less June 2026 => difference <less>
    subtract June crude production from July crude production => difference <subtract>
    crude oil production in 2026 minus June => -
    the difference in crude production between June and July as a percentage => difference percent <difference as percentage>
    which months did oil production fall => difference down <fall>
    how many months did oil production fall => difference down <fall>
    how many times did crude production drop below 1.6 million barrels => threshold below 1.6 million barrels <how many times drop below 1.6 million barrels>
    how is gas production trending => trend <how trending>
    what's the direction of oil production => trend <direction of>
    which direction is the crescent flare going => -
    is oil production improving => trend up <improving>
    gas production spike in March => difference up <spike>
    oil production compared with a year ago => compare <compared with>
    quarterly totals of gas production => list by quarter <quarterly>; sum <totals>
    highst oil production month => max <highst month>
    wetin be the highest oil production for 2026 => max <highest>
    which month e low pass for crude production => min <which month low pass>
    crude production don dey go down => trend down <don dey go down>
    gas production dey rise abi e dey fall => difference <rise abi e dey fall>
    how much gas do we produce per annum => list by year <per annum>
    how much crude production take increase => difference up <how much take increase>
    has crude production ever hit 2 million barrels a day => threshold above or equal 2 million barrels a day <hit 2 million barrels a day>
    the worst five months for oil production => rank 5 lowest <worst five months>
    order the months from best to worst for gas production => rank highest <order months from best to worst>
    average crude production over the 3 highest months => unsupported <average over 3 highest months>
  `);
});

test('the number of active rigs is a figure, which only the data of the site has', () => {
  assert.equal(read('most active rigs in 2025', realContext), 'max <most>');
  assert.equal(read('the lowest number of active rigs', realContext), 'min <lowest>');
});
