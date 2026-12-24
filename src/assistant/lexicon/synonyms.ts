// Words that mean the same, as data. A question and the names in data/ go through the same tables,
// so it does not matter which form a record uses.
//
// Only add a word here when it means the same in every question. A word that means something else
// in some places belongs to a tagger, which can look at the words around it. A misspelt word needs
// no entry: lexicon/spelling.ts reads it.

/**
 * Short forms with an apostrophe. "'s" after any other word shows an owner. This table and the next
 * are looked up with any word a visitor writes, and a plain object has one for "constructor".
 */
export const contractions = new Map(
  [
    "'s is what who where when how that there here it he she",
    "'m am i",
    "'d would i we",
    "'ll will i",
    "'ve have i you we they",
    "'re are you we they",
    "n't not do does did is are was were has have could should would",
  ].flatMap((line) => {
    const [end = '', word, ...starts] = line.split(' ');
    return starts.map((start) => [start + end, `${start} ${word}`] as const);
  }),
)
  .set("can't", 'can not')
  .set("won't", 'will not')
  .set("let's", 'let us');

/** Signs that are read as a word. */
export const signWords = new Map(
  Object.entries({
    '%': 'percent',
    '&': 'and',
    '+': 'plus',
    '₦': 'naira',
    $: 'dollars',
    '€': 'euros',
    '£': 'pounds',
    '🇳🇬': 'nigeria',
  }),
);

/**
 * Signs that change what is asked and that the assistant has no word for: other currencies and
 * flags, money, arrows, comparisons and crosses. Each becomes a word of its own, so that it is not lost
 * without notice. Smileys and other decoration are left out.
 */
export const meaningfulSigns =
  /\p{Sc}|\p{RI}{2}|[<>≤≥≠≈±×÷∑∆√∞]|[←-⇿⟰-⟿⤀-⥿⬀-⬑📈📉📊🔺🔻🔼🔽⏫⏬➕➖➗✖✗✘✕❌❎🚫⛔⬆⬇➡⬅↗↘💰💲💴💵💶💷💸‰]/u;

/** Units that people write without a space after the number. */
export const attachedUnits: ReadonlySet<string> = new Set(
  [
    'kg kgs kb mb bn m k t l km bpd bopd kbpd mbpd naira percent',
    'mt ton tons tonne tonnes ltr ltrs litre litres bbl bbls barrels mw mscf mmscf mmscfd bcf tcf',
    'day days week weeks wks month months mths mnths quarter quarters qtrs year years yrs',
  ].flatMap((line) => line.split(' ')),
);

/**
 * The words to read, and after the colon the words that people write for them. The longest entry
 * that fits is used, and an entry is not applied to its own result.
 */
export const synonyms: readonly (readonly [from: string, to: string])[] = [
  // Everyday Nigerian English and light Pidgin, and short forms in messages
  'what: wetin, wat',
  'what is: wetin be, wetin dey, wats, whats',
  'fee refund: fee back, fees back, money back',
  'please: abeg, abegi, biko, ejo, pls, plz, plse',
  'nigeria: naija, 9ja, naijas',
  'is: dey',
  'your: una, ur',
  'them: dem',
  'want to: wan',
  'that: sey, wey, dat',
  'this: dis',
  'kind of: kain',
  'inside: for inside',
  'please: make i know',
  'do you know: you sabi',
  // Yoruba for "word" or "matter", put before the subject of a question
  'about: oro, abt',
  'when: wen',
  'who is: whos',
  'where is: wheres',
  'where: whr',
  'how: hw',
  'you: u',
  'yours: urs',
  'are: r',
  'and: n, nd',
  'from: frm',
  'between: btw, btwn',
  'now: nw',
  'highest: hiest',
  'licence: licens, lisense',
  'every day: everyday',
  'thanks: thx, tnx',
  'much: mch',
  'give: giv',
  'good: gud',
  'do not: dont',
  'does not: doesnt',
  'did not: didnt',
  'can not: cant',
  'is not: isnt',
  'was not: wasnt',
  'has not: hasnt',
  'versus: vs',
  'difference: diff',
  'average: avg, ave',
  'maximum: max',
  'minimum: min',
  'percent: pct, per cent',
  'year: yr',
  'years: yrs',
  'month: mth',
  'months: mths',
  'quarter: qtr',
  'quarters: qtrs',
  'week: wk',
  'weeks: wks',
  'till: til',
  'through: thru',
  'next: nxt',
  'previous: prev',
  'production: prod',
  'government: govt',
  'federal government: fg',
  'company: coy',
  'business: biz, bizness',

  'a month: in a month',
  'go below: enter below',
  'go under: enter under',
  'share: slice',

  // "Pump" alone is also what a filling station has
  'we produce: we pump',
  'nigeria produce: nigeria pump',
  'produced: pumped',

  // The records say "power plants" for a group and "power station" for a name.
  'gas to power: gas goes to power, gas go to power',
  'gas to power plants: gas goes to power stations, gas go to power stations, gas went to power plants',
  'to power plant: to power station',
  'to power plants: to power stations, to the power stations',

  // "Crude is up on last year" sets this year against the last one
  'higher than last year: up on last year, up from last year',
  'lower than last year: down on last year, down from last year',
  'licensing round: oil block bidding, block bidding, oil block bid round, block bid round, oil bid round',
  'at the same time: at once',
  'annual report: yearly report, year end report, report for the year',
  'annual return: yearly return',
  'days are left: days remain, days remains, days is left',
  'on offer: up for sale',
  'blocks on offer: blocks for sale, blocks are for sale, block dey for sale',

  // "Rigs active, on standby and stacked" is a list of three
  'standby: on standby',

  // Gas that is burnt off is flared, and what is sold abroad is exported
  'flare: burn off',
  'flared: burnt off, burned off',
  'gas flared: gas dem burn, gas wey dem burn, gas wey dem dey burn, gas wey we burn, gas wey we dey burn',
  'gas flared: gas burnt, gas burned',
  'gas did we flare: gas did we burn, gas did nigeria burn',
  'gas does nigeria flare: gas do we burn, gas does nigeria burn',

  // What people call the figures of the fuel market
  ...['petrol', 'diesel'].flatMap((it) => [
    `${it} consumed: ${it} used`,
    `${it} does nigeria consume: ${it} does nigeria use, ${it} do nigerians use, ${it} do we use, ${it} do people use`,
    `${it} do we have in stock: ${it} do we have left, ${it} are left, ${it} left, ${it} remain, ${it} is left, ${it} remains, ${it} stock left`,
    `days of ${it} are in stock: days will ${it} last, days will our ${it} last, days will the ${it} last, days will the ${it} stock last`,
    `how many days of ${it} are in stock: how long will ${it} last, how long will our ${it} last, how long will the ${it} last`,
  ]),
  'gas sold locally: gas sold in nigeria',
  'to power plants: do power plants get, do power plants use, do power plants receive',
  'what was the oil price: how much did oil sell for, how much was oil sold for',
  'oil is produced: oil comes out',
  'gas is produced: gas comes out',
  ...['does', 'did', 'do', 'in total', 'were', 'are'].map(
    (next) => `barrels of oil ${next}: barrels ${next}`,
  ),
  'crude is produced: crude comes out',
  'export: sell abroad',
  'exported: sold abroad',

  // The fee for a company, and not the fee of a company for the licensing round
  'much is cac registration: much to register a company',
  'cost of cac registration: cost to register a company, cost to register a business',

  // "On my own website"
  'my: my own',
  'our: our own',

  // "Natural gas" and "gas" are one product, in names as well: "compressed natural gas".
  'gas: natural gas, gass',
  // Another product than both words say
  'ngl: natural gas liquids, gas liquids',

  // Names that people write as one word, or as two
  'port harcourt: portharcourt',
  'akwa ibom: akwaibom',
  'cross river: crossriver, crossrivers',
  'rainoil: rain oil',
  'filling station: filing station',
  'totalenergies: total energies',
  'ob3: ob 3',

  // Spelling. Three letters are too few to be corrected, and a prise is an English word.
  'price: prise',
  // "Last" with an ending, so it counts as a known word.
  'latest: lastest',
  'utilisation: utilization',
  'refuelling: refueling',
  'utilised: utilized',
  'utilise: utilize',
  'licence: license',
  'licences: licenses',
  'licensed: licenced',
  'licensing: licencing',
  'litre: liter',
  'litres: liters',
  'tonne: ton',
  'tonnes: tons',
  'centre: center',
  'fibre: fiber',
  'programme: program',
  'sulphur: sulfur',
  'liquefied: liquified',
  'organisation: organization',
  'authorisation: authorization',
].flatMap((line) => {
  const [to = '', others = ''] = line.split(': ');
  return others.split(', ').map((from) => [from, to] as const);
});

/**
 * Words with one meaning in questions about figures. Used to recognise the name of a measure in
 * another order or form: "how much gas did Nigeria sell locally" has every word of "domestic gas
 * sales". The first word stands for the others.
 */
export const wordFamilies: readonly string[] = [
  'production produce produces produced producing output outputs',
  'sales sale sell sells selling sold',
  'domestic domestically local locally',
  'imports import imported importing',
  'exports export exported exporting',
  'flared flare flares flaring',
  'consumption consume consumes consumed consuming',
  'supply supplies supplied supplying',
  'received receive receives receiving receipt receipts',
  'delivered deliver delivers delivering delivery deliveries',
  'utilised utilise utilising utilisation',
  'use uses used using usage',
];

/** Phrases that mean "domestic" when a measure has that word in its name, and nothing otherwise. */
export const domesticPhrases: readonly string[] = [
  'at home',
  'to ourselves',
  'here at home',
  'inside nigeria',
  'within nigeria',
  'inside the country',
  'within the country',
  'in the domestic market',
  'in the local market',
  'to the domestic market',
  'to the local market',
];

/**
 * What a product means when a question names nothing else about it: "oil in June" asks for oil
 * production. The phrase is looked up among the names of measures. Without a match, the word stays
 * a part of a name, and the visitor is asked.
 */
export const bareProducts: Record<string, string> = {
  oil: 'oil production',
  gas: 'gas production',
};
