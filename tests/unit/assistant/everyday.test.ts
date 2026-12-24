// Messages as people send them: Pidgin, misspelt words, something said around the question, and
// two questions in one sentence. The plain question after the sign "=" gets the same reply.
import test from 'node:test';
import { checkReplies, checkSame } from '../../fixtures/whole.ts';

test('everyday sentences and Pidgin are read as the plain question', () => {
  checkSame(`
    how many litres of diesel we dey burn per day = diesel consumption
    how much fuel do we use everyday = petrol consumption
    how many days diesel we get for ground = how many days of diesel are in stock
    how many days petrol is remaining = how many days of petrol are in stock
    year wey nigeria flare gas pass = which year had the highest gas flared
    month wey we produce crude pass for 2025 = which month had the highest crude production in 2025
    which one we dey burn pass, diesel or petrol = diesel consumption and petrol consumption
    gas wey we sell inside the country for July 2026 = domestic gas sales in July 2026
    how much gas we dey produce everyday = how much is gas production a day
    highest gas we ever produced = highest gas production ever
    are we pumping more crude now = is crude production going up
    is nigeria flaring more gas these days = is gas flaring going up
    is gas production reducing = is gas production going down
    is most of our diesel made here = is domestic diesel more than diesel imports
    do we still import most of our petrol = are petrol imports more than domestic petrol
    are petrol imports going up or down lately = are petrol imports going up or down
  `);
});

test('a short second question that the reply answers by itself is not one more question', () => {
  checkSame(`
    how much crude oil did we produce, and which month is it for? = how much crude oil did we produce
    what is the latest gas flaring figure? which month is that = what is the latest gas flaring figure
    did crude production rise in May 2026, and by how much? = did crude production rise in May 2026
    gas production in May 2026, how much e be = gas production in May 2026
  `);
  // Without a change or a comparison before it, "by how much" asks for one.
  checkReplies(`
    crude oil in May 2026 and by how much => not_covered
  `);
});

test('other ways to say which figure is meant', () => {
  checkSame(`
    condensate on its own, May 2026 = condensate, May 2026
    oil alone without condensate in May 2026 = crude oil without condensate in May 2026
    who collects the crude oil production figures = what is the source of the crude oil production figures
    where una carry the gas flaring figures from = what is the source of the gas flaring figures
    gas wey nigerian customers buy in May 2026 = domestic gas sales in May 2026
    gas sold to the home market in July 2026 = domestic gas sales in July 2026
    how did gas production do in May 2026 = what was gas production in May 2026
    was crude production in May 2026 better or worse than in April 2026 = what was crude production in May 2026 compared to April 2026
    is the November 2026 crude figure final or can it still change = is the November 2026 crude figure final
    did crude or gas grow faster in 2025 = did crude or gas grow more in 2025
    did crude production fall below 1.3 million barrels at some point in 2026 = did crude production fall below 1.3 million barrels in 2026
    what did our wells give in May 2026 = what was oil production in May 2026
  `);
  checkReplies(`
    Do we export more gas than we use? => answer: ~domestic gas
    Is LPG still subsidised? => not_covered: !petrol subsidy
  `);
});

test('"final" and "at all" are asked of the figures, also of several months', () => {
  checkReplies(`
    are the petrol import figures for August to October 2026 final => answer: they are not marked as provisional
    are the gas production figures for June to August 2026 final => answer: no, July and August 2026 are provisional
    is the oil production figure for October 2026 final or can it still change => answer: no, it is provisional
    did crude production go below 1.3 million barrels a day at all in 2026 => answer: no, none of the 11 months
    did crude production go below 1.35 million barrels a day at all in 2026 => answer: yes, 1 of the 11 months was below
  `);
});

test('a word for the present day adds nothing to a question', () => {
  checkSame(`
    which refineries are currently working = which refineries are working
    which refineries are working at the moment = which refineries are working
    refineries that are still shut = refineries that are shut
    which terminals are operating right now = which terminals are operating
    do we still import diesel = do we import diesel
    is gas still being flared = is gas being flared
    most recent petrol import figure you've got = most recent petrol import figure
  `);
});

test('"the 2025 average" is that of the year, also beside a month', () => {
  checkReplies(`
    Is oil production in November 2026 higher than the 2025 average? => answer: November 2026 and the average of 2025: yes
    was gas flared in May 2026 above the 2025 average => answer: May 2026 and the average of 2025: yes
    Is oil production still below the 2025 average? => answer: November 2026 and the average of 2025: no
    is crude production below last year's average => answer: November 2026 and the average of 2025: no
    average crude in June 2025 and 2026 => answer: June 2025 and June 2026
    how many months of 2025 was crude above the average => answer: were above their average
  `);
});

test('an environmental impact is not the reason for a figure', () => {
  checkReplies(`
    impact of vandalism on oil production => not_covered: ~why a figure changed
    Do I need an environmental impact statement for a gas pipeline => not_covered: !why a figure changed
    Do I need an environmental impact assessment for a gas plant => not_covered: !why a figure changed
  `);
});

test('a misspelt month is read beside a misspelt figure', () => {
  checkSame(`
    condensat prodcution septmber = condensate production september
    gas exprots janury 2026 = gas exports january 2026
    diesel suply octobr = diesel supply october
    filing station lisence cost = filling station licence cost
  `);
});

test('what somebody said is checked against the figure', () => {
  checkReplies(`
    my boss said petrol imports fell in October 2026. is it true? => answer: ~October 2026
    people say we pumped 1.4 million barrels a day in June 2026 => answer: No.
    "Nigeria flared 30,000 MMSCF in May 2026" true or false => answer: No. | {gas-flared 2026-05}
    Crude 1,600 kb/d and condensate 180.18 kb/d in June 2026. Is this correct? => answer: Not all of it. | {crude 2026-06} | {condensate 2026-06}
    I heard that production rose in November. Is it true? => clarify
  `);
});

test('a claim about exports is not judged by production', () => {
  checkReplies(`
    did Nigeria export 1.7 mb/d in June 2026 => not_covered: ~crude oil exports
    they said Nigeria exported 1.7 mb/d in June 2026 => not_covered: ~crude oil exports
    is it true that nigeria imported 1.7 million barrels a day in June 2026 => not_covered
    did we sell 1.7 million barrels a day in November 2026 => not_covered
  `);
});

test('what people say of themselves is left aside, and what limits the question is not', () => {
  checkReplies(`
    I own two stations in Kaduna. What was diesel supply in October 2026? => answer: {diesel-supply 2026-10} | ~Left aside
    useless bot. how much gas was flared in May 2026 => answer: {gas-flared 2026-05}
    fuel is scarce here today. how many days of petrol stock do we have? => answer: {petrol-stock-days 2026-11}
    hello sir i am a student in Enugu State and my lecturer asked me to find out how much condensate nigeria produced in May 2026 => answer: {condensate 2026-05}
    foolish question but what is a barrel => answer: Barrel
    will the diesel last long => answer: {diesel-stock-days latest}
    how many days can our petrol stock last => answer: {petrol-stock-days latest}
    did we import more diesel than we refine in May 2026 => answer: ~2026
    how much crude did our refineries get in May 2026 => answer: {crude-to-refineries 2026-05}
    crude production minus what the refineries took in May 2026 => answer: Crude oil minus crude to refineries, May 2026
    how much gas is remaining in our cylinder => not_covered: !retail
    We have a jetty. What does the permit cost? => not_covered
    I have a depot. What is condensate? => answer: Condensate
    hello sir, how much diesel was imported in May 2026 => answer: {diesel-imports 2026-05}
    our editor wants the crude figure for May 2026 => answer: {crude 2026-05}
    I live in Delta State. How much oil does it produce? => not_covered
    We are Shell. How much oil did we produce in May 2026? => not_covered
    I live in Ghana. What was oil production in May 2026? => not_covered
  `);
});

test('the half that the site has is answered, and the other half is named', () => {
  checkReplies(`
    gas production in May 2026 and where is Agbami => answer: {gas 2026-05} | ~Not answered here
    price of diesel and diesel imports October 2026 => answer: {diesel-imports 2026-10} | ~price of diesel
    oil price in May 2026, kerosene price too => answer: {price-crude 2026-05} | ~kerosene price
    crude exports and condensate production in May 2026 => answer: {condensate 2026-05} | ~crude exports
    gas flared and gas reserves in May 2026 => answer: {gas-flared 2026-05} | ~gas reserves in May 2026
    petrol imports in May 2026 and forecast for 2027 => answer: {petrol-imports 2026-05} | ~forecast for 2027
  `);
});

test('a sentence whose halves belong together is not cut', () => {
  checkReplies(`
    oil and gas revenue in 2025 => not_covered
    crude and petrol prices in October 2026 => not_covered
    oil production in May 2026 and gas production in June 2026 by Shell => not_covered
    in Ogun State, what was gas production in May 2026 => not_covered
    difference between crude exports and crude production in May 2026 => not_covered
    crude oil production in May 2026 for oil and gas contractors => not_covered
    what is condensate and what is crude oil => answer: Condensate | ~Not answered here
  `);
});

test('a sentence with the same words is no answer to another kind of question', () => {
  checkReplies(`
    how long does it take to construct a filling station => not_covered: !prison
    how often do inspectors come to a depot => not_covered
    how many workers are in the oil and gas industry => not_covered
    can a tourist own a petrol station => not_covered
    does Nigeria import crude oil from abroad => not_covered
    what is the penalty for hoarding diesel => not_covered: !₦
    when will the country stop importing petrol => not_covered: past months
    will Nigeria end gas flaring by 2030 => not_covered: past months
    when does the data end => answer: runs to
    which work requires no permit => not_covered
    what happens after the bids are submitted => not_covered
    what size of plot does a petrol station need => not_covered
  `);
});
