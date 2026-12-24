// Questions about change, comparison and trend, with the reply that each one should get. The reply was
// worked out from data/ before the assistant read the question. Figures are not written down here,
// because new ones arrive every month: tests/unit/assistant/intents/change.test.ts works them out from
// data/ with its own arithmetic.
//
// After "=>" stand the measure and what the reply has to show:
//
//   crude; 2026-06 -> 2026-07      both months and the change from the first to the second
//   crude; 2026-06, 2026-07, ...   three or more months side by side, with the highest and the lowest
//   crude; trend 2026-01..2026-11  first, last, highest and lowest month, and how often it rose
//   crude; now                     the latest month against the month before and a year before
//   crude; mean X / Y              the averages of two or more spans, and the change between them
//   crude; sum X / Y               the same for totals
//   crude; 2026-06 / mean X        one month against an average
//   crude; largest up X            the largest rise from one month to the next, also "down" and "any"
//   crude; steps X                 the change of every month against the one before
//   crude; no figure: words        a refusal that has these words
//   ask                            a question back with complete questions
//   -                              nothing for this intent to say: another one replies, or nobody
//
// "latest" is the latest month with a figure, and "latest-1" the published month before it. Flags:
//
//   says up, says down   the question claims this, so the reply starts with yes or no
//   assumes up           the question takes it for granted, so the reply says so when it is wrong
//   percent              asked for in percent
//   in <unit>            asked for in this unit
//   chart                a chart was asked for, so the reply links the page that draws one
//
// The date is 2026-12-23, and lastMonths says how far each measure went on that day.
import type { Context } from '../../src/assistant/contract.ts';
import { contextFor } from '../../src/assistant/pipeline.ts';
import { realContext } from './assistant.ts';

const list = `
Months side by side
compare crude june and july 2026 => crude; 2026-06 -> 2026-07
Which was higher for oil, May or June? => combined; 2026-05 -> 2026-06
Is November crude higher than October? => crude; 2026-10 -> 2026-11; says up
Was crude in October lower than in September 2026? => crude; 2026-09 -> 2026-10; says down
Was crude production in May higher than in June 2026? => crude; 2026-05 -> 2026-06; says down
oil in June against oil in May => combined; 2026-05 -> 2026-06
How does oil production in November compare with June? => combined; 2026-06 -> 2026-11
How did petrol supply in November 2026 compare to November 2025? => petrol-supply; 2025-11 -> 2026-11
compare petrol imports for February 2025 and February 2026 => petrol-imports; 2025-02 -> 2026-02
Nov 2026 oil production vs Nov 2024 => combined; 2024-11 -> 2026-11
Bonny Light price in October 2026 compared with October 2025 => price-crude; 2025-10 -> 2026-10
Were there more active rigs in March than in January 2026? => rigs-active; 2026-01 -> 2026-03; says up
active rigs March 2026 vs January 2026 => rigs-active; 2026-01 -> 2026-03
Which month had more gas flared, July or August 2026? => gas-flared; 2026-07 -> 2026-08
compare domestic gas sales in march, april and may 2026 => domestic; 2026-03, 2026-04, 2026-05
Oil production in 2026-03 and 2026-09, compare => combined; 2026-03 -> 2026-09
compare condensate for June and November => condensate; 2026-06 -> 2026-11
is diesel supply in nov better than oct => diesel-supply; 2026-10 -> 2026-11; says up
Abeg compare oil for June and July for me => combined; 2026-06 -> 2026-07
Compare oil production in January, February and March 2026 => combined; 2026-01, 2026-02, 2026-03
compere crude oil in agust and setember 2026 => crude; 2026-08 -> 2026-09
crude oil: 08/2026 versus 09/2026 => crude; 2026-08 -> 2026-09
Compare cooking gas supply in October and November => lpg-supply; 2026-10 -> 2026-11
Compare petrol stock days in January 2026 and November 2026 => petrol-stock-days; 2026-01 -> 2026-11
Compare the domestic share of gas in January and August 2026 => domestic-share; 2026-01 -> 2026-08
How does last month compare with the month before for crude? => crude; 2026-10 -> 2026-11
compare oil production now and a year ago => combined; latest-12 -> latest
Is oil production higher now than in January? => combined; 2026-01 -> latest; says up
Is crude production higher than in January 2025? => crude; 2025-01 -> latest; says up
How much did crude differ between June and July? => crude; 2026-06 -> 2026-07
Compare crude in June 2024, June 2025 and June 2026 => crude; 2024-06, 2025-06, 2026-06
oil production June 2026 or June 2025, which is bigger => combined; 2025-06 -> 2026-06
compare gas production in August and October 2026 => gas; no figure: October 2026
Compare gas flared in March, June and October 2026 => gas-flared; no figure: October 2026

Change
Did crude production fall in July 2026? => crude; 2026-06 -> 2026-07; says down
how much did gas production drop in July => gas; 2026-06 -> 2026-07; assumes down
By how much did crude oil go up in May 2026? => crude; 2026-04 -> 2026-05; assumes up
change in petrol supply, March 2026 => petrol-supply; 2026-02 -> 2026-03
What was the percentage change in oil production in February 2026? => combined; 2026-01 -> 2026-02; percent
month on month change in crude for October => crude; 2026-09 -> 2026-10
yoy change in crude november 2026 => crude; 2025-11 -> 2026-11
year-on-year growth in domestic gas sales, May 2026 => domestic; 2025-05 -> 2026-05; assumes up
Did oil production increase last month? => combined; 2026-10 -> 2026-11; says up
Has gas flaring gone down from January to August 2026? => gas-flared; 2026-01 -> 2026-08; says down
By what percent did Bonny Light price rise between February and April 2026? => price-crude; 2026-02 -> 2026-04; assumes up; percent
How many more rigs were active in October 2025 than in January 2025? => rigs-active; 2025-01 -> 2025-10; assumes up
June to July change in oil production => combined; 2026-06 -> 2026-07
oil production July minus June 2026 => combined; 2026-06 -> 2026-07
What is the difference in crude output between May 2025 and May 2026? => crude; 2025-05 -> 2026-05
Did petrol imports reduce in Feb 2026? => petrol-imports; 2026-01 -> 2026-02; says down
How did the condensate share change from June to November 2026? => condensate-share; 2026-06 -> 2026-11
drop in crude between november 2025 and february 2026 => crude; 2025-11 -> 2026-02; assumes down
oil price change in October 2026 => price-crude; 2026-09 -> 2026-10
growth rate of crude oil production in May 2026 => crude; 2026-04 -> 2026-05; assumes up; percent
What happened to oil production in February 2026? => -
oil production, november vs october, percentage change => combined; 2026-10 -> 2026-11; percent
Did domestic gas sales go up or down in August 2026 compared with the same month last year? => domestic; 2025-08 -> 2026-08
how much higher is crude in November than in February 2026 => crude; 2026-02 -> 2026-11; assumes up
crude oil production change from the previous month => crude; latest-1 -> latest
did oil production fall in june => combined; 2026-05 -> 2026-06; says down
By how many barrels did crude production rise in June 2026? => crude; 2026-05 -> 2026-06; assumes up; in barrels a day
By how many barrels a day did crude rise in May 2026? => crude; 2026-04 -> 2026-05; assumes up; in barrels a day
how much did gas production fall in July 2026 in Bscf => gas; 2026-06 -> 2026-07; assumes down; in Bscf
e don increase? oil production in September => combined; 2026-08 -> 2026-09
How did gas production change in September 2026? => gas; no figure: September 2026
How did active rigs change in January 2026? => rigs-active; no figure: December 2025
How did oil production change in January 2024? => combined; no figure: December 2023
change in crude oil in December 2026 => crude; no figure: December 2026
Did gas production rise last month? => gas; no figure: November 2026
how much did crude rise in June in tonnes => crude; no figure: density

Trend
Is crude production going up? => crude; now; says up
crude trend => crude; now
How is oil production doing? => combined; now
Did gas production go up? => gas; now; says up
how is gas production doing this year => gas; trend 2026-01..latest
Trend of gas flaring since 2021 => gas-flared; trend 2021-01..latest
Is gas flaring falling since January 2025? => gas-flared; trend 2025-01..latest; says down
oil production trend from January to June 2026 => combined; trend 2026-01..2026-06
How has the price of Bonny Light moved in 2026? => price-crude; trend 2026-01..latest
Are petrol imports declining? => petrol-imports; now; says down
Has petrol supply recovered since February 2026? => petrol-supply; trend 2026-02..latest; says up
did crude recover after March 2024? => crude; trend 2024-03..latest; says up
domestic gas sales trend over the last six months => domestic; trend latest-5..latest
oil production trajectory this quarter => combined; trend 2026-10..latest
crude output over time => crude; trend 2024-01..latest
How has crude production changed over the years? => crude; trend 2024-01..latest
how has oil production changed in the last 10 years => combined; trend 2024-01..latest
Is our oil production improving? => combined; now; says up
is oil production stable? => combined; now
active rigs trend since January 2025 => rigs-active; trend 2025-01..latest
diesel supply trend last 3 months => diesel-supply; trend latest-2..latest
has oil production been falling since June 2026 => combined; trend 2026-06..latest; says down
wetin be the trend for crude oil this year => crude; trend 2026-01..latest
gas production trend last quarter => gas; trend 2026-07..2026-08
Is the domestic share of gas rising this year? => domestic-share; trend 2026-01..latest; says up
how have gas exports moved since 2024 => gas-exports; trend 2024-01..latest
trend in oil production in the first half of 2026 => combined; trend 2026-01..2026-06
Is gas production falling over the past year => gas; trend latest-11..latest; says down
E don go up or e don come down since January? I mean oil production => combined; trend 2026-01..latest
how much has crude dropped since June => crude; trend 2026-06..latest; assumes down
petrol stock trend in 2026 => petrol-stock-days; trend 2026-01..latest
Is gas flaring getting worse? => gas-flared; now; says up
trending direction of crude oil production in 2025 => crude; trend 2025-01..2025-12
How has gas production moved since August 2026? => gas; no figure: August 2026
trend of gas production from September to November 2026 => gas; no figure: September
crude oil in 2027, is it rising => crude; no figure: 2027

Charts
chart of crude oil 2026 => crude; trend 2026-01..latest; chart
Plot gas flared from January 2024 to December 2025 => gas-flared; trend 2024-01..2025-12; chart
draw a graph of petrol imports in 2026 => petrol-imports; trend 2026-01..latest; chart
line chart of Bonny Light prices since 2020 => price-crude; trend 2020-01..latest; chart
bar chart oil production Q3 2026 => combined; trend 2026-07..2026-09; chart
graph oil production => combined; trend 2024-01..latest; chart
show graph of oil production last 6 months => combined; trend latest-5..latest; chart
can you plot domestic gas sales for me? => domestic; trend 2021-01..latest; chart
I want a chart showing crude oil production in 2025 => crude; trend 2025-01..2025-12; chart
give me a graph for active rigs => rigs-active; trend 2024-01..latest; chart
chart monthly oil production 2025 => combined; trend 2025-01..2025-12; chart
plot oil production for June, July and August 2026 => combined; 2026-06, 2026-07, 2026-08; chart
trend chart of gas exports in 2025 => gas-exports; trend 2025-01..2025-12; chart
charts for crude oil between March and October 2026 => crude; trend 2026-03..2026-10; chart
Make a graph of LPG supply this year => lpg-supply; trend 2026-01..latest; chart
grahp of crude oil this year => crude; trend 2026-01..latest; chart
plot of crude oil from june 2026 till date => crude; trend 2026-06..latest; chart
graph of gas production over time => gas; trend 2021-01..latest; chart
chart of petrol stock days in 2026 => petrol-stock-days; trend 2026-01..latest; chart
a chart comparing oil production in 2025 and 2026 => combined; mean 2025-01..2025-11 / 2026-01..2026-11; chart
plot petrol consumption since October 2025 => petrol-consumption; trend 2025-10..latest; chart
chart of the condensate share in 2026 => condensate-share; trend 2026-01..latest; chart
graph of crude oil price from 2008 to 2010 => price-crude; trend 2008-01..2010-12; chart
chart of gas to power plants => gas-to-power; trend 2025-11..latest; chart
download chart of crude oil in 2026 => crude; trend 2026-01..latest; chart
can i see crude oil on a graph, jan - nov 2026 => crude; trend 2026-01..2026-11; chart
visualise crude oil production for 2026 => crude; trend 2026-01..latest; chart
Plot crude oil for June and November 2026 => crude; 2026-06 -> 2026-11; chart
Abeg draw me chart for oil production 2025 => combined; trend 2025-01..2025-12; chart
show me how crude moved in 2025 on a chart => crude; trend 2025-01..2025-12; chart
chart of gas production for October 2026 => gas; no figure: October 2026
plot oil production in 2020 => combined; no figure: 2020

Years, quarters and averages
Compare average crude oil production in 2025 and 2026 => crude; mean 2025-01..2025-11 / 2026-01..2026-11
Was oil production higher in 2025 than in 2024? => combined; mean 2024-01..2024-12 / 2025-01..2025-12; says up
Oil production Q2 2026 vs Q1 2026 => combined; mean 2026-01..2026-03 / 2026-04..2026-06
Compare gas production in Q1 and Q2 2026 => gas; sum 2026-01..2026-03 / 2026-04..2026-06
How did average oil production change from 2024 to 2025? => combined; mean 2024-01..2024-12 / 2025-01..2025-12
total gas flared in 2024 compared with 2025 => gas-flared; sum 2024-01..2024-12 / 2025-01..2025-12
is gas production this year higher than last year => gas; sum 2025-01..2025-08 / 2026-01..2026-08; says up
Compare the first half of 2025 with the first half of 2026 for crude => crude; mean 2025-01..2025-06 / 2026-01..2026-06
gas production 2021 versus 2025 => gas; sum 2021-01..2021-12 / 2025-01..2025-12
How did oil production change in 2025? => combined; mean 2024-01..2024-12 / 2025-01..2025-12
Did domestic gas sales grow in 2025? => domestic; sum 2024-01..2024-12 / 2025-01..2025-12; says up
did crude production increase this year => crude; mean 2025-01..2025-11 / 2026-01..2026-11; says up
how did gas flaring change in Q2 2026 => gas-flared; sum 2026-01..2026-03 / 2026-04..2026-06
year on year change in oil production for Q2 2026 => combined; mean 2025-04..2025-06 / 2026-04..2026-06
Was oil production in June 2026 above average? => combined; 2026-06 / mean 2024-01..latest; says up
How far below the 2025 average was crude in September 2025? => crude; 2025-09 / mean 2025-01..2025-12; assumes down
Is oil production above the average for 2025? => combined; latest / mean 2025-01..2025-12; says up
annual change in gas production since 2021 => gas; sum 2021-01..2021-12 / 2022-01..2022-12 / 2023-01..2023-12 / 2024-01..2024-12 / 2025-01..2025-12 / 2026-01..2026-08
compare gas exports in 2023, 2024 and 2025 => gas-exports; sum 2023-01..2023-12 / 2024-01..2024-12 / 2025-01..2025-12
by how much did total domestic gas sales rise between Q1 and Q2 2026 => domestic; sum 2026-01..2026-03 / 2026-04..2026-06; assumes up
average Bonny Light price in 2025 vs 2024 => price-crude; mean 2024-01..2024-12 / 2025-01..2025-12
was the average number of active rigs higher in 2025 than in 2024 => rigs-active; mean 2024-01..2024-10 / 2025-01..2025-10; says up
total crude oil production in 2025 compared to 2024 => crude; sum 2024-01..2024-12 / 2025-01..2025-12
compare gas production in Q2 and Q3 2026 => gas; mean 2026-04..2026-06 / 2026-07..2026-08
compare oil production this quarter with last quarter => combined; mean 2026-07..2026-09 / 2026-10..2026-11
H1 2026 against H2 2025 for domestic gas sales => domestic; sum 2025-07..2025-12 / 2026-01..2026-06
How does 2026 compare with 2025 for crude? => crude; mean 2025-01..2025-11 / 2026-01..2026-11
did average petrol consumption fall in 2026 vs 2025 => petrol-consumption; mean 2025-01..2025-11 / 2026-01..2026-11; says down
percentage change in total gas production, 2024 to 2025 => gas; sum 2024-01..2024-12 / 2025-01..2025-12; percent
Compare average crude production in the first half of 2026 with the average for July to November 2026 => crude; mean 2026-01..2026-06 / 2026-07..2026-11
How does crude production compare with last year? => crude; mean 2025-01..2025-11 / 2026-01..2026-11
Is gas production higher than last quarter? => gas; no figure: 2026
compare average oil production in 2019 and 2025 => combined; no figure: 2019
compare total Bonny Light price in 2024 and 2025 => price-crude; no figure: added up

Largest change, and the change of every month
Which month had the biggest drop in oil production in 2026? => combined; largest down 2026-01..latest
When did crude oil grow the most in 2025? => crude; largest up 2025-01..2025-12
biggest monthly increase in gas production since 2021 => gas; largest up 2021-01..latest
largest fall in Bonny Light price => price-crude; largest down 2006-01..latest
steepest decline in active rigs => rigs-active; largest down 2024-01..latest
Largest change in petrol supply in 2026 => petrol-supply; largest any 2026-01..latest
biggest percentage drop in petrol imports in 2026 => petrol-imports; largest down 2026-01..latest; percent
what was the sharpest rise in gas flaring in 2025 => gas-flared; largest up 2025-01..2025-12
Biggest drop in crude between June and November 2026 => crude; largest down 2026-06..2026-11
which month did oil production fall the most => combined; largest down 2024-01..latest
month on month changes in oil production in 2026 => combined; steps 2026-01..latest
monthly change in crude from June to November 2026 => crude; steps 2026-06..2026-11
month-on-month growth of domestic gas sales in 2025 => domestic; steps 2025-01..2025-12
monthly percentage change in crude for 2026 => crude; steps 2026-01..latest; percent
Biggest rise in gas production from September 2026 => gas; no figure: September 2026

Asking back
What changed? => ask
compare June and July => ask
Is it rising or falling? => ask
how did gas sales change in June 2026? => ask
chart for 2026 => ask
compare oil production => ask
Compare crude oil production in June => ask

Not for this intent, or for nobody
Why did crude fall in July 2026? => -
What caused the rise in oil production in June? => -
Will oil production rise in 2027? => -
Is oil production expected to fall next year? => -
Did Shell's oil production rise in June? => -
Did oil production in Rivers State increase in June? => -
How did petrol prices change in June? => -
chart of fuel prices in 2026 => -
What is the difference between crude oil and condensate? => -
difference between LPG and LNG => -
compare oil and gas production in August => -
Compare crude oil with condensate in June 2026 => -
Did the flare penalty increase in 2026? => -
Did the OPEC quota rise in 2026? => -
change of ownership of OML 40 => -
how do I change the name on my licence => -
How did oil production change on 5 June? => -
did oil production rise this week => -
median change in crude oil in 2026 => -
average monthly change in crude in 2026 => -
trend in proven reserves of gas => -
compare Dangote and Port Harcourt refinery => -
increase in licence fees since 2025 => -
Compare oil production in June 2026 with Ghana => -
Did oil production in Angola rise in 2026? => -
Is oil production good? => -
second biggest drop in oil production in 2026 => -
compare offshore oil production in June and July => -
oil production change in June by operator => -
Did crude exports rise in June 2026? => -
How has the exchange rate moved since June? => -
How did gas production change in June compared with the target? => -
Forcados production trend 2026 => -
Did condensate rise by more than 5% in June 2026? => -
`;

export interface ChangeQuestion {
  /** The heading it stands under. */
  group: string;
  question: string;
  /** The part before the first semicolon, unless the line is "ask" or "-". */
  measure?: string;
  /** What the reply shows, or "ask", or "-". */
  shows: string;
  flags: readonly string[];
}

export const changeQuestions: readonly ChangeQuestion[] = list.split('\n\n').flatMap((block) => {
  const [group = '', ...lines] = block.trim().split('\n');
  return lines.map((line): ChangeQuestion => {
    const at = line.lastIndexOf('=>');
    const [question, reply] = [line.slice(0, at).trim(), line.slice(at + 2).trim()];
    const [measure = '', shows, ...flags] = reply.split(';').map((part) => part.trim());
    return shows === undefined
      ? { group, question, shows: measure, flags }
      : { group, question, measure, shows, flags };
  });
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
const { data, now } = realContext;
const last = new Map(
  data.series.map(({ id, source }) => {
    const month = lastMonths[id] ?? lastMonths[source];
    if (!month) throw new Error(`Add the last month of "${source}" to lastMonths`);
    return [id, month];
  }),
);

/** Whether a series had this month on that date. New files do not change what is the latest. */
export const wasPublished = (series: string, month: string): boolean =>
  month <= (last.get(series) ?? '');

/** The data of the site as it was on that date. */
export const changeContext: Context = contextFor(
  {
    ...data,
    series: data.series.map((series) => ({
      ...series,
      observations: series.observations.filter(({ period }) => wasPublished(series.id, period)),
    })),
  },
  now,
);
