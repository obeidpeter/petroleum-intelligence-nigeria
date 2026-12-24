// Questions that mix what several taggers read: a state and a month, a term inside a figure, a
// negation with a quarter, a unit with a comparison, a company in the middle. What each one says was
// decided before the assistant read it. The taggers have their own lists. This one is about what
// becomes of a meaning when they meet, so it lists everything that a question says:
//
//   crude, gas-exports?      a measure, and the first of several that a word may stand for
//   2026-06, 2026-01..latest, last 3, latest, unread    a time
//   max, difference up       a calculation, written as in operations.test.ts
//   in barrels, per day      a unit
//   state/edo, asset/bonga   a place or a record. Names made of ordinary words may be left out here.
//   #fuel-prices             a subject that the site does not cover
//   ?why                     a question word that says what is asked for
//   not june                 words that are ruled out
//   ~greeting                small talk
//   | from, to               words that nobody reads, which stop an answer
//
// The date is 2026-12-23 and the real content in data/ is meant.

const list = `
A place and a time
How much oil did Rivers State produce in June 2026? => combined; 2026-06; state/rivers; #state-production
gas production in Delta last month => gas; 2026-11; state/delta; #state-production
Kano petrol consumption in May => petrol-consumption; state/kano; 2026-05
Which refineries in Delta State started in 2025? => layer/refinery; state/delta; 2025-01..2025-12 | started
depots in Lagos and Ogun => layer/depot; state/lagos; state/ogun
crude production in Bayelsa since January => crude; state/bayelsa; 2026-01..latest; #state-production
Is there any oil field in Edo or Ondo? => combined; layer/field; state/edo; state/ondo | is, there
oil production in Nigeria in March => combined; 2026-03
gas flared in the Niger Delta in August 2026 => gas-flared; region/niger-delta; 2026-08; #flaring-detail
Rivers in May => 2026-05 | rivers
Warri oil output in July => town/warri; combined; 2026-07; #state-production
rigs in Akwa Ibom in March 2026 => rigs-active; state/akwa-ibom; 2026-03; #rig-detail
Does Kogi have a refinery? => state/kogi; layer/refinery | have
Which state had the highest oil production in June? => max; combined; 2026-06; #state-production
pipelines from Ajaokuta to Kano => asset/akk
oil spills in Bayelsa in 2025 => combined; state/bayelsa; 2025-01..2025-12; #spill-detail
May production in Imo => 2026-05; state/imo; #state-production
What was domestic gas sales in Lagos in Q2? => domestic; state/lagos; 2026-04..2026-06
crude from Ondo, June 2026 => crude; state/ondo; 2026-06; #state-production | from
oil production in Abuja this year => combined; state/fct; 2026-01..2026-12; #state-production

A term inside a figure, or around one
What is the daily average of crude oil production in June? => mean; crude; 2026-06; per day
royalty on crude oil in 2026 => crude; 2026-01..2026-12; term/royalty
What is associated gas production in August? => gas-associated; 2026-08
marginal field production in June => 2026-06; #field-production
deferred production in June 2026 => term/deferred-production; 2026-06
condensate share of liquids in May => condensate-share; 2026-05
flare penalty in 2026 => gas-flared; term/flare-penalty; 2026-01..2026-12
gas flaring penalty and gas flared in August => gas-flared; gas-flared; term/flare-penalty; 2026-08
What does stock days mean for petrol? => ?meaning; petrol-stock-days
active rig count in March => rigs-active; 2026-03
OPEC quota and oil production in November => term/opec-quota; combined; 2026-11
proven reserves of gas in 2026 => #reserves; gas; 2026-01..2026-12
Is Bonny Light sweet crude? => crude; term/bonny-light; term/sweet-crude | is
pump price of petrol in June => #fuel-prices; 2026-06
difference between associated and non-associated gas => difference; gas-associated; gas-nonassociated
year-on-year change in gas flared for August => difference year-before; gas-flared; 2026-08
production capacity in 2026 => term/production-capacity; 2026-01..2026-12
barrels a day of condensate in October => condensate; in barrels a day; 2026-10
crude oil lifting schedule for June => crude; event/lifting-schedule-estimate; 2026-06
gas to power plants in October compared with September => gas-to-power; 2026-10; compare; 2026-09

Something left out, and a time
oil production in Q2 but not in May => combined; 2026-04..2026-06; not in may; 2026-05
crude output for 2026 excluding January => crude; 2026-01..2026-12; not january; 2026-01
every month except June for gas production => list by month; not june; 2026-06; gas
gas production without flaring in August => gas; not flaring; gas-flared; 2026-08
oil excluding condensate in Q1 2026 => crude; 2026-01..2026-03
condensate, not crude, in June => condensate; not crude; crude; 2026-06
not last month, the month before: oil production => not last month; 2026-11; 2026-10; combined
average oil production in 2026 without the first quarter => mean; combined; 2026-01..2026-12; not the first quarter; 2026-01..2026-03
Which month except November was highest for crude? => max; not november; 2026-11; crude
no June, only July gas production => not june; 2026-06; 2026-07; gas
crude oil production other than in Q3 => crude; not in q3; 2026-07..2026-09
Never mind June, what about July oil? => 2026-06; 2026-07; combined | never, mind
domestic gas sales not counting August => domestic; not august; 2026-08
Why are there no figures for December? => ?why; not figures; 2025-12
gas sold locally, not exported, in 2026 => domestic; not exported; gas-exports; 2026-01..2026-12
oil production in all months but March => combined; all; not march; 2026-03
isn't oil production higher than in June? => combined; compare up; 2026-06
total gas for 2026 less January => sum; gas; 2026-01..2026-12; not january; 2026-01
Show oil for May and not June => combined; 2026-05; not june; 2026-06
neither June nor July, August gas production => not june; not july; 2026-06; 2026-07; 2026-08; gas

A unit and a comparison
oil in June and July in million barrels a day => combined; 2026-06; 2026-07; in million barrels a day
Which months had gas above 230,000 MMSCF? => threshold above 230000 MMSCF; gas
how much higher was crude in June than May in barrels => difference up; crude; 2026-06; 2026-05; in barrels
Compare petrol imports with petrol consumption in litres => compare; petrol-imports; petrol-consumption; in litres
Was oil below 1.6 million barrels per day in December 2025? => combined; threshold below 1.6 million barrels a day; 2025-12
lowest month for domestic gas sales in Bscf => min; domestic; in Bscf
by how many barrels a day did crude fall in May => difference down; crude; in barrels a day; 2026-05
average oil price in dollars per barrel this year => mean; price-crude; in US$/barrel; 2026-01..2026-12
convert gas production in August to cubic metres => gas; 2026-08; in cubic metres | convert, to
oil versus gas in barrels of oil equivalent => combined; compare; gas; in barrels of oil equivalent
how many tonnes of cooking gas did we import in November? => in tonnes; lpg-imports; 2026-11
months with more than 1,700 kb/d in 2026 => threshold above 1700 thousand barrels a day; 2026-01..2026-12
petrol supply in million litres a day, last three months => petrol-supply; in million litres a day; last 3
difference between June and July gas in percent => difference percent; gas; 2026-06; 2026-07
Did Nigeria ever produce 2 million barrels of oil a day? => combined; all; per day | 2, million
gas flared per day in August in MMSCF => gas-flared; 2026-08; in MMSCF/d
active rigs above 30 in which months => rigs-active; threshold above 30
petrol stock under 20 days this year => petrol-stock-days; threshold below 20 days; 2026-01..2026-12
oil price over $100 since January => price-crude; threshold above 100 US$; 2026-01..latest
highest gas production in Bscf a day in 2025 => max; gas; in Bscf/d; 2025-01..2025-12

A company in the middle
How much oil did Shell produce in June? => combined; body/shell; 2026-06; #operator-production
What did NNPC say about October oil production? => body/nnpc; 2026-10; combined | say
NUPRC gas production figures for August => body/nuprc; gas; 2026-08
CBN crude production in October => crude-cbn; 2026-10
Does Dangote import crude in November? => asset/dangote; body/dangote; crude; 2026-11; #imports
Chevron crude output versus Shell in 2026 => crude; compare; body/shell; 2026-01..2026-12; #operator-production
how many rigs does NNPC have in March 2026 => rigs-active; body/nnpc; 2026-03; #rig-detail | have
gas sold by Seplat in May => domestic?; body/seplat; 2026-05 | by
Who is behind the NUPRC oil figures for June? => ?who; body/nuprc; combined; 2026-06 | behind
Is TotalEnergies or Shell bigger in oil production? => body/totalenergies; body/shell; compare up; combined; #operator-production
NMDPRA petrol supply in October compared to imports => body/nmdpra; petrol-supply; 2026-10; compare; petrol-imports
How much did NLNG export in August? => asset/nigeria-lng; 2026-08; #asset-activity
What share of oil production does NNPC own? => share; combined; body/nnpc; #operator-production | own
oil production by Shell, Chevron and ExxonMobil in 2025 => combined; body/shell; 2025-01..2025-12; #operator-production | by, chevron, exxonmobil
Ask NUPRC why gas production fell in July => body/nuprc; ?why; gas; difference down; 2026-07; #causes | ask
Bonga oil output for June => asset/bonga; combined; 2026-06; #field-production
Dangote refinery petrol supply in November => asset/dangote; petrol-supply; 2026-11
Did NNPC's petrol imports rise in October? => body/nnpc; petrol-imports; difference up; 2026-10; #imports
Total oil production in 2026 => sum; combined; 2026-01..2026-12
TotalEnergies oil production in 2026 => body/totalenergies; combined; 2026-01..2026-12; #operator-production

A place on the map with a figure or a time
Is the Dangote refinery bigger than Port Harcourt? => asset/dangote; compare up; town/port-harcourt | is
What was Dangote refinery output in October in litres? => asset/dangote; 2026-10; in litres; #refinery-output
When did the AKK pipeline start carrying gas? => ?when; asset/akk; gas | start, carrying
crude through Forcados terminal in June => crude; asset/forcados-oil-terminal; 2026-06 | through
Egbin power station gas use in August => asset/egbin-power-station; gas-field-use?; 2026-08
Bonny price in June => town/bonny; price-crude?; 2026-06
Which depots in Apapa opened in 2025? => layer/depot; town/apapa; 2025-01..2025-12 | opened
Kaduna refinery production last year => asset/kaduna-refinery; 2025-01..2025-12; #refinery-output
Where is the refinery in Kaduna? => ?where; layer/refinery; state/kaduna
how far is Bonny terminal from Port Harcourt => ?how; asset/bonny-oil-terminal; town/port-harcourt | far, from
Agbami output in 2025 => asset/agbami; 2025-01..2025-12; #field-production
OB3 and AKK in 2026 => asset/ob3; asset/akk; 2026-01..2026-12
List gas plants in Rivers State commissioned since 2023 => list; layer/processing; state/rivers; 2023-01..latest | commissioned
Trains at Nigeria LNG in June => asset/nigeria-lng; 2026-06 | trains
gas flared at Bonga in August => gas-flared; asset/bonga; 2026-08; #flaring-detail
Erha and Bonga oil in barrels a day => asset/erha; asset/bonga; combined; in barrels a day; #field-production
what does Warri refinery do with crude in June => asset/warri-refinery; crude; 2026-06 | with
Is Port Harcourt refinery producing petrol this month? => asset/port-harcourt; petrol-supply?; 2026-12; #refinery-output
rigs on Bonga in March => rigs-active; asset/bonga; 2026-03; #rig-detail
pipeline vandalism and oil output in June => combined; 2026-06

Several figures and several times
Oil in June and gas in July => combined; 2026-06; gas; 2026-07
Compare oil and gas for the last three months => compare; combined; gas; last 3
crude and condensate separately for June and July => crude; condensate; 2026-06; 2026-07
gas production, gas sales and gas exports in August => gas; domestic?; gas-exports; 2026-08
Was June better than May for oil and gas? => 2026-06; compare up; 2026-05; combined; gas
oil price and oil production in October => price-crude; combined; 2026-10
petrol and diesel imports in November => petrol-imports; diesel-imports; 2026-11
Q1 and Q2 total for crude and gas => 2026-01..2026-03; 2026-04..2026-06; sum; crude; gas
from June to August, how did gas and domestic sales change => 2026-06..2026-08; difference; gas; domestic
which was higher in June, crude in barrels or condensate in barrels => compare up; 2026-06; crude; in barrels; condensate; in barrels
oil production this year and last year => combined; 2026-01..2026-12; 2025-01..2025-12
gas flared as a share of gas production in May => gas-flared-share; 2026-05
petrol supply minus petrol consumption in October => petrol-supply; not petrol consumption; petrol-consumption; 2026-10
rigs and oil output from January to March 2026 => rigs-active; combined; 2026-01..2026-03
November 2025 and November 2026 crude => 2025-11; 2026-11; crude
gas to power and gas to industry last month => gas-to-power; gas-to-industry; 2026-11
How did crude move while gas fell in July? => trend; crude; difference down; gas; 2026-07 | while
highest oil month and lowest gas month in 2026 => max; combined; min; gas; 2026-01..2026-12
condensate in May plus condensate in June => condensate; 2026-05; condensate; 2026-06 | plus
average crude and total gas in Q3 => mean; crude; sum; gas; 2026-07..2026-09

A calculation over a time that counts from today
highest oil production in the last 6 months => max; combined; last 6
average gas production since June => mean; gas; 2026-06..latest
top 3 months for crude this year => rank 3 highest; crude; 2026-01..2026-12
Did oil go up last month? => combined; difference up; 2026-11
month-on-month change in crude for the last quarter => difference month-before; crude; 2026-07..2026-09
total oil produced so far this year => sum; combined; 2026-01..2026-11
trend in petrol stock over the past year => trend; petrol-stock-days; last 12
biggest drop in gas production in 2025 => largest-change down; gas; 2025-01..2025-12
how many months since January was crude above average => threshold above average; crude; 2026-01..latest
second lowest month for domestic sales in 2025 => rank place 2 lowest; domestic; 2025-01..2025-12
oil production two months ago compared with a year ago => combined; 2026-10; compare; 2025-10
graph of the oil price from January to October => trend chart; price-crude; 2026-01..2026-10
year to date gas flared versus same period last year => 2026-01..2026-11; gas-flared; compare; unread
by what percent did crude rise between May and June => difference up percent; crude; 2026-05..2026-06
When did oil production last exceed 1.7 million barrels a day? => ?when; threshold above 1.7 million barrels a day; combined | last
sum of gas production in the first two quarters => sum; gas; 2026-01..2026-06
is oil production falling this quarter => combined; trend down; 2026-10..2026-12
rank 2026 months by gas production => rank highest; 2026-01..2026-12; gas
lowest petrol stock since 2025 => min; petrol-stock-days; 2025-01..latest
Did gas recover after the fall in May? => gas; trend up; difference down; 2026-05 | after

Subjects that the site does not cover
Why did crude drop in February 2026 in Bayelsa? => ?why; crude; difference down; 2026-02; state/bayelsa; #causes
price of petrol in Kano last month => #fuel-prices; state/kano; 2026-11
forecast gas production for January 2027 => #forecasts; unsupported; gas; 2027-01
How much does Nigeria earn from crude in 2026? => #revenue; crude; 2026-01..2026-12
crude oil exports to India in June => crude; #exports; country/india; 2026-06 | to
How much oil was stolen in Rivers in 2025 => combined; #oil-theft; state/rivers; 2025-01..2025-12
How much gas reserves does Bonga have? => gas; #reserves; asset/bonga | have
demand for cooking gas in Lagos in December => #demand; lpg-supply?; state/lagos; 2025-12
Brent versus Bonny Light in October => #other-crude-prices; compare; term/bonny-light; price-crude; 2026-10
How much oil will Nigeria produce in 2030? => combined; #forecasts; 2030-01..2030-12
Should I buy NNPC shares in 2027? => #market-advice; body/nnpc; 2027-01..2027-12
oil production in Angola vs Nigeria in June => combined; #other-countries; country/angola; compare; 2026-06
which company produced the most gas in 2025 => #operator-production; max; gas; 2025-01..2025-12
diesel price versus petrol price in May => #fuel-prices; compare; petrol-supply?; 2026-05 | price
how much is 12.5 kg of gas in Abuja => ?how-much-is; #fuel-prices; gas; state/fct | 12.5, kg
crude oil theft and crude production in May => #oil-theft; crude; crude; 2026-05
gas demand versus gas supply in October => #demand; compare; gas; gas-supply; 2026-10
Which oil companies own PPL 3012? => #licence-holders; block/ppl-3012; combined | companies
names of the rigs drilling in March => #rig-detail; rigs-active; 2026-03 | drilling
Will the 2026 licensing round raise oil production? => 2026-01..2026-12; term/licensing-round; combined | will, raise

Everyday language, small talk and slips
abeg how much crude we pump for June => crude; 2026-06
Good morning, wetin be oil production for May => ~greeting; combined; 2026-05
which month gas production pass for 2026 => max; gas; 2026-01..2026-12
oil prodution vs gas prodution in Febuary => combined; compare; gas; 2026-02
hw much oil dem produce for naija last mnth => combined; 2026-11
Thanks! And what about gas in August? => ~thanks; gas; 2026-08
Hello, which month was the lowest for crude? => ~greeting; min; crude
pls share condensate for June n July => condensate; 2026-06; 2026-07
Oil production rose in June. Why? => combined; difference up; 2026-06; ?why; #causes
I am a student, what was gas flared in 2025? => gas-flared; 2025-01..2025-12
gas production agust 2026 in bscf/day pls => gas; 2026-08; in Bscf/d
na how much be crude price now => ?how-much-is; price-crude; latest
Where can I see oil production for June? => ?where; combined; 2026-06 | can, i, see
OIL PRODUCTION IN MAY 2026, BARRELS PER DAY => combined; 2026-05; in barrels a day
i wan know gas wey dem sell for inside naija for March => domestic; 2026-03
Compare June and July for crude please, and thanks => compare; 2026-06; 2026-07; crude; ~thanks
gas in 2025 (total) => gas; 2025-01..2025-12; sum
crude oil: June, July, August 2026 => crude; 2026-06; 2026-07; 2026-08
how many barrels of crude per day in May, and in June? => in barrels a day; crude; 2026-05; 2026-06
is 1.7 million barrels a day the highest oil production in 2026? => max; combined; 2026-01..2026-12 | 1.7, million
`;

export interface Mixed {
  question: string;
  /** What it says. */
  says: string[];
  /** The words that nobody reads, in small letters. */
  left: string[];
}

export const mixed: Mixed[] = list.split('\n').flatMap((line) => {
  const [question, reading] = line.split(' => ');
  if (!question || reading === undefined) return [];
  const [says = '', left = ''] = reading.split(' | ');
  return [
    {
      question,
      says: says.split(';').map((part) => part.trim()),
      left: left.split(',').flatMap((word) => word.trim() || []),
    },
  ];
});
