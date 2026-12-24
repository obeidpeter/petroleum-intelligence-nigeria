// Questions as people write them in messages: something said first, the everyday names of the
// figures, and a claim that they heard.
import test from 'node:test';
import { checkReplies } from '../../fixtures/whole.ts';

test('a sentence before the question is left aside, and the reply says so', () => {
  checkReplies(`
    I am writing about the environment. How much gas was flared in 2024? => answer: {gas-flared 2024} | ~was not read
    diesel is hard to find here. how many days of diesel are in stock? => answer: {diesel-stock-days 2026-11} | ~was not read
    The seller was rude. where can i complain about a filling station => answer|not_covered: !₦
  `);
});

test('a sentence that may say which figure is meant is not left aside', () => {
  checkReplies(`
    We are Shell. How much oil was produced in June 2026? => not_covered
    I live in Ghana. What was oil production in June 2026? => not_covered
    Not July. What was oil production? => not_covered
    I have 3 wells. How much oil was produced in June 2026? => not_covered
    The refinery in Warri is old. What does it produce? => not_covered
  `);
});

test('the figures have everyday names', () => {
  checkReplies(`
    how much diesel do nigerians use => answer: {diesel-consumption 2026-11}
    petrol used in october 2026 => answer: {petrol-consumption 2026-10}
    how many days of diesel do we have left => answer: {diesel-stock-days 2026-11}
    how much gas do we burn => answer: {gas-flared 2026-08}
    how much was oil sold for in 2021 => answer: {price-crude 2021}
    how much gas do power plants use => answer: {gas-to-power 2026-11}
    you sabi oil price for march 2025 => answer: {price-crude 2025-03}
    how many days are left to register for the round => answer: !stock
    how much gas comes out in a day => answer|not_covered: !levies
    how many barrels did nigeria pump in 2024 => answer: 566.8 million barrels
    how many barrels do we produce every day => answer: Oil and condensate, November 2026
    how long will our diesel last => answer: {diesel-stock-days 2026-11}
  `);
});

test('a place that is being restored counts as shut, and the title says both', () => {
  checkReplies(`
    which refineries are closed now? => answer: not running or being restored | ~Port Harcourt | ~Warri | ~Kaduna | ~Duport | !Dangote
    are all nnpc refineries down => answer: 3 of the 3
    are all refineries in nigeria working => answer: recorded as operating
    is kaduna refinery closed => answer: not running
  `);
});

test('why a year differs from another is refused with the two averages', () => {
  checkReplies(`
    Why did oil production rise from 2024 to 2025? => not_covered: no reason for it | ~an average of
    Why was gas flaring lower in 2024 than in 2025? => not_covered: rose from 2024 to 2025 | ~an average of
    Why was gas flaring higher in 2024 than in 2025? => not_covered: did not fall | ~an average of
  `);
});

test('a message that leans on an earlier one is told to ask in full', () => {
  checkReplies(`
    the third one => help: whole question
    what else? => help: whole question
    tell me some more => help: whole question
    number 3 please => help: whole question
    explain it again => help: whole question
    how many => help: whole question
    more rigs in 2026 than in 2025? => answer: !whole question
    Gas flaring rose in 2025. Why? => not_covered: Gas flared
    pls explain => help: whole question
  `);
});

test('praise and anger get a calm reply, and never hide a question', () => {
  checkReplies(`
    you are great, thanks => help: welcome
    I really like this => help: welcome
    you are stupid => help: when you are ready
    let us gist => help: when you are ready
    how body => help: Hello
    you are great. how much gas was flared in june 2026? => answer: {gas-flared 2026-06}
    rubbish. how many rigs were active in march 2026? => answer: {rigs-active 2026-03}
    are you a robot => answer: program
  `);
});

test('one word of several texts gets a question back, and no text by chance', () => {
  checkReplies(`
    levy => clarify: What do you want to know
    pay => clarify: What do you want to know
    how do i apply => clarify: What do you want to know | ~Who may bid
    community => clarify: What do you want to know
    penalties => clarify: What do you want to know | ~Gas flaring rules
    who can i complain to => answer: complain
    royalty in the Nigeria Tax Act => answer: taxes and royalties
  `);
});

test('only a licence and a gas cylinder have a rule for how long they last', () => {
  checkReplies(`
    how long does a petrol station last => not_covered
    how long does a fuel truck last => not_covered
    how many years does a pipeline last => not_covered
    how long does a cooking gas cylinder last => answer: 15 years
    how long does a filling station licence last => answer: 31 December
    how long does the CAC registration last => answer|not_covered: !31 December
  `);
});

test('selling gas is a business, and a tanker of petrol has a price that nobody publishes', () => {
  checkReplies(`
    what permit do i need to sell gas in my street => answer: Category D
    i want to be selling gas, which licence => answer: Category D
    how much is one drum of diesel => not_covered: !₦
    how much is a truck of petrol => not_covered: !₦
    how much is a litre of kerosene => not_covered: !₦
    what does the licence to operate a filling station cost => answer: ₦
  `);
});

test('a limit in millions is one of barrels when the figures are for oil', () => {
  checkReplies(`
    was crude above 1.4 million in june 2026 => answer: 1,400 kb/d | {crude 2026-06}
    was oil production below 1.6 million in january 2025 => answer: 1,600 kb/d | {combined 2025-01}
    was gas flaring above 2 million in june 2026 => not_covered
  `);
});

test('the word beside a misspelt one tells what it stands for', () => {
  checkReplies(`
    escravos gas plnt => answer: Escravos gas plant
    is wari refinery running => answer: Warri Refining
    where is bony oil terminal => answer: Bonny Oil Terminal
    wari => not_covered|clarify: !cold
    gas plnt in 2025 => not_covered|clarify|answer: !plot
  `);
});

test('a claim is checked without the words that ask whether it is true', () => {
  checkReplies(`
    true or false, kaduna refinery is working => answer: Kaduna Refining and Petrochemical Company: not running
    is it true that warri refinery shut down => answer: Warri Refining
    is it true that gas flaring rose in 2025 => answer: gas flared
    crude production rose in august 2026. is that correct? => answer: no | {crude 2026-07 - crude 2026-08}
    is it true => answer: publishers
  `);
});

test('the first of two questions is answered when the second one has no answer', () => {
  checkReplies(`
    is warri refinery working and how much is fuel there => answer: Warri Refining | ~how much is fuel there
    where is kaduna refinery and who is the minister => answer: Kaduna | ~who is the minister
    how much was crude in june 2026, and how much was condensate by Shell? => not_covered
    kaduna and warri refinery, where are they => answer: Kaduna | Warri
  `);
});

test('a question about a cost and something else starts with the cost', () => {
  checkReplies(`
    how much is the lubricant licence and how long is it valid => answer: Lubricants distribution | ~Until 31 December of the year of issue
    how much does a filling station licence cost and who issues it => answer: filling station | ~Official fees of NMDPRA
  `);
});

test('what is said about oneself before the question is left aside, with or without a full stop', () => {
  checkReplies(`
    my thesis is on condensate. what was condensate in june 2025 => answer: {condensate 2025-06} | ~was not read
    I am a journalist writing about power. How much gas went to power plants in september 2026? => answer: {gas-to-power 2026-09}
    before tax. what was crude in june 2026 => not_covered
    net. what was crude in june 2026 => not_covered
  `);
});

test('a project of the visitor or on the map is no forecast', () => {
  checkReplies(`
    which gas projects are in rivers state => answer: Rivers
    what is the projected crude production for 2028 => not_covered: past months only
    oil production is projected to rise in 2028, is that right => not_covered
  `);
});

test('what the country spends is refused, and no text about a levy stands in for it', () => {
  checkReplies(`
    how much does the government spend on diesel imports => not_covered: no revenue series
    how much did nigeria spend on lng => not_covered: no revenue series
    how much do i spend on a haulage permit => answer|not_covered: !revenue
  `);
});

test('a sentence about another regulator or without the limiting word is no answer', () => {
  checkReplies(`
    how long does a NUPRC payment for a permit stay valid => answer: 12 months
    can one firm hold both an upstream and a downstream licence => not_covered|answer: !MDOGISP
  `);
});

test('up on last year and down from last year set this year against the last one', () => {
  checkReplies(`
    is condensate up on last year => answer: Condensate, average for 2025 | and 2026
    is gas production down from last year => answer: for 2025 | and 2026
    did condensate go up last year => answer: 2024 and 2025
  `);
});

test('the blocks for sale and the days left to register are those of the licensing round', () => {
  checkReplies(`
    how many blocks are up for sale => answer: licensing round
    which oil blocks are for sale in nigeria => answer: licensing round
    how many days do we have left to register for block bidding => answer: registration closes
    how many days before registration closes => answer: registration closes
  `);
});

test('a leak or a fire gets a word of safety and no text about a fine', () => {
  checkReplies(`
    I can smell gas in my shop, what now => not_covered: emergency | ~call the emergency services
    the cylinder in our kitchen is leaking => not_covered: emergency | !₦
    a petrol tanker caught fire on the road near us => not_covered: emergency
    the pipeline in our village leaks, who can I tell => not_covered: emergency | ~NOSDRA
    how much is a leak test for my tanker => answer|not_covered: !emergency
    must a company repair a gas leak => answer|not_covered: !emergency
  `);
});

test('the cost of registering a company is that of the companies registry', () => {
  checkReplies(`
    how much does it cost to register a company in nigeria => answer: Registering a private company | ₦10,000 per
    how much to register a company for a filling station => answer: ₦
    how much is the registration fee for the licensing round => answer: ~US$10,000
  `);
});

test('a message that asks nothing gets a line that fits it, and never a text by chance', () => {
  checkReplies(`
    this bot is rubbish => help: Please try other words
    you people are fools => help: Please try other words
    why is this app so stupid => help: Please try other words
    that was very helpful, thanks boss => help: You are welcome
    good job my guy => help: You are welcome
    na gode sosai => help: You are welcome
    happy easter to you and your family => help: the same to you
    wishing you a prosperous new year => help: the same to you
    my cousin was injured at the depot => help: sorry to hear that
    we lost our neighbour yesterday => help: sorry to hear that
    my wife works offshore => help: What would you like to know
    I am a student from Kogi => help: What would you like to know
    my uncle works for a gas company => help: What would you like to know
    testing testing => help: It works
    are you there => help
    how your people => help: Hello
    next week => help: whole question
  `);
});

test('a remark never hides a question, a danger or a business', () => {
  checkReplies(`
    this is useless, how much diesel did we import in May 2026 => answer: {diesel-imports 2026-05}
    my brother works offshore, how many rigs were active in March 2026 => answer: {rigs-active 2026-03}
    my husband was burnt by petrol, who do I call => not_covered: emergency services
    I own a filling station => answer: filling station
    is this figure correct => answer|not_covered|clarify: !You are welcome
    happy new year, what was crude production in May 2026 => answer: {crude 2026-05}
  `);
});

test('a message in another language is told which ones the assistant reads', () => {
  checkReplies(`
    combien coute le petrole au Nigeria => help: reads English and Nigerian Pidgin
    qual foi a producao de petroleo em junho => help: reads English and Nigerian Pidgin
    nawa ne kudin gas yau => help: reads English and Nigerian Pidgin
    kini owo epo petirolu loni => help: reads English and Nigerian Pidgin
    нефть => help: reads English and Nigerian Pidgin
    wetin be condensate => answer: !reads English
    la crude production in May 2026 => answer|not_covered: !reads English
  `);
});

test('a phone number is no budget and is not repeated, and a sum is one', () => {
  checkReplies(`
    07012345678 => help: cannot call | !7012345678
    call me on +234 701 234 5678 => help: cannot call | !5678
    my whatsapp number is 09098765432 => help: cannot call | !9098765432
    70000000000 => help: A number alone | !70,000
    7 => help: A number alone
    3000000 => answer: With ₦3,000,000
    I have ₦70,000,000,000, what can I start => answer: With ₦70,000,000,000
  `);
});

test('what the pages of the site do not say about it is said', () => {
  checkReplies(`
    who is behind the money for this platform => not_covered: do not say who pays
    is this website sponsored by a company => not_covered: do not say who pays
    do you store my questions => not_covered: do not say what is kept
    is my information private here => not_covered: do not say what is kept
    can i get the android app => not_covered: name no app
    do I have to pay to use this website => not_covered: no price for using it
    who pays the levy => answer|not_covered|clarify: !do not say who pays
  `);
});

test('a refund and bad fuel are complaints, and fees that are paid are not', () => {
  checkReplies(`
    the attendant refused to refund my petrol money => answer: Complain to the supplier
    station sold me fuel with water in the petrol => answer: Complain to the supplier
    they cheated me at the gas shop, where do I report => answer: Complain to the supplier
    can I get a refund of the NMDPRA application fee => answer|not_covered: !Complain to the supplier
  `);
});

test('whether the subsidy and the quota hold is said in the first line', () => {
  checkReplies(`
    is petrol still subsidised => answer: 29 May 2023
    don dem end fuel subsidy => answer: 29 May 2023
    what is a fuel subsidy => answer: Fuel subsidy
    did nigeria exceed its opec quota in November 2026 => answer: Yes. Crude oil output was 101%
    was nigeria below the opec quota in November 2026 => answer: No. Crude oil output was 101%
    did nigeria exceed its opec quota in May 2026 => not_covered: ~November 2026
    who must pay the oil royalty => answer: The company that produces the petroleum
  `);
});

test('of two changes the one that nobody can work out is named as well', () => {
  checkReplies(`
    growth of diesel supply and crude production in 2025 => answer: crude oil up | Diesel supply cannot be compared
    change in gas flared and gas exports in 2025 => answer: gas flared | gas exports | !cannot be compared
  `);
});

test('a refusal names the words once and gives a question that has an answer', () => {
  checkReplies(`
    petrol supply in May 2026 for the red team => not_covered: ~did not understand "red team" | ~petrol supply in May 2026?
    diesel imports for left handed people => not_covered: ~national figures by month | ~For example, ask
    blah blah wibble => not_covered: ~Please try other words
  `);
});
