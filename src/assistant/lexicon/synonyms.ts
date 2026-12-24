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
  Object.entries({
    "what's": 'what is',
    "who's": 'who is',
    "where's": 'where is',
    "when's": 'when is',
    "how's": 'how is',
    "that's": 'that is',
    "there's": 'there is',
    "here's": 'here is',
    "it's": 'it is',
    "he's": 'he is',
    "she's": 'she is',
    "let's": 'let us',
    "i'm": 'i am',
    "i'd": 'i would',
    "i'll": 'i will',
    "i've": 'i have',
    "you're": 'you are',
    "you've": 'you have',
    "we're": 'we are',
    "we've": 'we have',
    "we'd": 'we would',
    "they're": 'they are',
    "they've": 'they have',
    "can't": 'can not',
    "won't": 'will not',
    "don't": 'do not',
    "doesn't": 'does not',
    "didn't": 'did not',
    "isn't": 'is not',
    "aren't": 'are not',
    "wasn't": 'was not',
    "weren't": 'were not',
    "hasn't": 'has not',
    "haven't": 'have not',
    "couldn't": 'could not',
    "shouldn't": 'should not',
    "wouldn't": 'would not',
  }),
);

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
    'day days week weeks wks month months mths mnths quarter quarters qtrs year years yrs',
  ].flatMap((line) => line.split(' ')),
);

/**
 * One or more words, and the words to read instead. The longest entry that fits is used, and an
 * entry is not applied to its own result.
 */
export const synonyms: Record<string, string> = {
  // Everyday Nigerian English and light Pidgin
  wetin: 'what',
  'wetin be': 'what is',
  'wetin dey': 'what is',
  abeg: 'please',
  abegi: 'please',
  biko: 'please',
  ejo: 'please',
  naija: 'nigeria',
  '9ja': 'nigeria',
  naijas: 'nigeria',
  dey: 'is',
  una: 'your',
  dem: 'them',
  wan: 'want to',
  sey: 'that',
  wey: 'that',
  'for inside': 'inside',
  // Yoruba for "word" or "matter", put before the subject of a question
  oro: 'about',

  // "Pump" alone is also what a filling station has
  'we pump': 'we produce',
  'nigeria pump': 'nigeria produce',
  pumped: 'produced',

  // The records say "power plants" for a group and "power station" for a name.
  'gas goes to power': 'gas to power',
  'gas go to power': 'gas to power',
  'gas goes to power stations': 'gas to power plants',
  'gas go to power stations': 'gas to power plants',
  'to power station': 'to power plant',
  'to power stations': 'to power plants',
  'to the power stations': 'to power plants',

  // "Rigs active, on standby and stacked" is a list of three
  'on standby': 'standby',

  // Gas that is burnt off is flared, and what is sold abroad is exported
  'burn off': 'flare',
  'burnt off': 'flared',
  'burned off': 'flared',
  'gas dem burn': 'gas flared',
  'gas wey dem burn': 'gas flared',
  'gas wey dem dey burn': 'gas flared',
  'gas wey we burn': 'gas flared',
  'sell abroad': 'export',
  'sold abroad': 'exported',

  // "On my own website"
  'my own': 'my',
  'our own': 'our',

  // Short forms in messages
  wat: 'what',
  wen: 'when',
  wats: 'what is',
  whats: 'what is',
  whos: 'who is',
  wheres: 'where is',
  hw: 'how',
  whch: 'which',
  u: 'you',
  ur: 'your',
  urs: 'yours',
  r: 'are',
  n: 'and',
  nd: 'and',
  frm: 'from',
  btw: 'between',
  btwn: 'between',
  pls: 'please',
  plz: 'please',
  plse: 'please',
  thx: 'thanks',
  tnx: 'thanks',
  dont: 'do not',
  doesnt: 'does not',
  didnt: 'did not',
  cant: 'can not',
  isnt: 'is not',
  wasnt: 'was not',
  hasnt: 'has not',
  vs: 'versus',
  diff: 'difference',
  avg: 'average',
  ave: 'average',
  max: 'maximum',
  min: 'minimum',
  pct: 'percent',
  'per cent': 'percent',
  yr: 'year',
  yrs: 'years',
  mth: 'month',
  mths: 'months',
  mnth: 'month',
  mnths: 'months',
  qtr: 'quarter',
  qtrs: 'quarters',
  wk: 'week',
  wks: 'weeks',
  til: 'till',
  thru: 'through',
  nxt: 'next',
  prev: 'previous',
  prod: 'production',
  govt: 'government',
  fg: 'federal government',
  coy: 'company',
  biz: 'business',
  bizness: 'business',
  bussiness: 'business',
  softwear: 'software',

  // "Natural gas" and "gas" are one product, in names as well: "compressed natural gas".
  'natural gas': 'gas',
  // Another product than both words say
  'natural gas liquids': 'ngl',
  'gas liquids': 'ngl',

  // Names that people write as one word, or as two
  portharcourt: 'port harcourt',
  akwaibom: 'akwa ibom',
  crossriver: 'cross river',
  crossrivers: 'cross river',
  'rain oil': 'rainoil',
  'total energies': 'totalenergies',
  'ob 3': 'ob3',

  // Spelling. Three letters are too few to be corrected, and a prise is an English word.
  prise: 'price',
  gass: 'gas',
  // "Last" with an ending, so it counts as a known word.
  lastest: 'latest',
  utilization: 'utilisation',
  refueling: 'refuelling',
  utilized: 'utilised',
  utilize: 'utilise',
  license: 'licence',
  licenses: 'licences',
  licenced: 'licensed',
  licencing: 'licensing',
  liter: 'litre',
  liters: 'litres',
  ton: 'tonne',
  tons: 'tonnes',
  center: 'centre',
  fiber: 'fibre',
  program: 'programme',
  sulfur: 'sulphur',
  liquified: 'liquefied',
  organization: 'organisation',
  authorization: 'authorisation',
};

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
