// Ordinary words by what they do in a question. Word accounting (account/index.ts) reads these
// lists. A word in none of them, and in no name, is one that the assistant did not understand.

const set = (...lines: string[]): ReadonlySet<string> => new Set(lines.join(' ').split(' '));

/** Words of politeness and address. What stands next to one does not belong to the subject. */
export const politeWords = set(
  'please kindly thanks thank hello hi hey dear sir madam ma sorry okay ok sha sef jare oga boss',
  'chairman abi nko na o ooh oh yes yeah',
);

/**
 * Other names for "a figure". They add nothing to the name of a measure. "Rate" and "value" do:
 * the flaring rate is a share, and the value of exports is money.
 */
export const figureWords = set(
  'figure figures number numbers data datum level levels amount amounts volume volumes statistic',
  'statistics stat stats reading readings record records result results information info details',
  'report reports reported',
);

/**
 * Words that an answer may leave out without a mention. Nothing here may change what a question
 * asks for. "Why", "not", "by" and "will" do, so they are missing on purpose.
 */
export const ignorableWords: ReadonlySet<string> = new Set([
  ...politeWords,
  ...figureWords,
  ...set(
    // Articles, pronouns and determiners
    'a an the this that these those some any each all both such i me my mine we us our ours you',
    'your yours he him his she her it its they them their one ones there here',
    // Auxiliary verbs. "May" is here because the periods tagger marks it when it is a month.
    'is are was were be been being am do does did done have has had having can could would should',
    'may might must shall',
    // Words that ask for a figure. "How" alone asks for something else.
    'what which much many',
    // Prepositions and conjunctions. The word after one is looked at separately.
    'of for in on at to from with about as into and or also so then but',
    // Requests
    'tell show give get got find see look check know want wants wanted need needs like help let say',
    'said ask asking asked question answer provide display bring',
    'calculate compute work out quick quickly briefly brief briefing short simple simply just only',
    'exactly exact precise precisely roughly approximately actual actually really overall',
    'memory opinion wondering wonder curious interested trying try able possible understand',
    // The whole country is what every national figure covers.
    'nigeria nigerian nigerians nigerias national nationally nationwide nation country countrywide',
    'federal republic',
  ),
]);

/** What follows one of these narrows the question: "by Shell", "in the north". */
export const linkingWords = set(
  'of for in on at to from with about as into by per via near around inside outside within without',
  'among through across',
);

/**
 * The only ignorable words that a misspelt word may be read as. Any other one would make an unknown
 * word disappear: "Shell" is not "shall".
 */
export const correctableFillers = set(
  'what which where when much many does please show give about from nigeria nigerian figure figures',
);

/** Requests that are filler only when they open a sentence: "Draft a briefing on crude oil". */
export const openingWords = set(
  'export download print draft write prepare create make generate summarise summarize state name',
  'quote read retrieve fetch pull go proceed',
);

/** Words that speak of time. One that no tagger used stops every answer. */
export const timeWords = set(
  'day days daily week weeks weekly fortnight month months monthly quarter quarters quarterly',
  'half halves year years yearly annual annually decade decades century season weekend',
  'today tonight yesterday tomorrow now nowadays currently current latest newest recent recently',
  'last previous previously past next coming upcoming future earlier early later late ago since',
  'until till before after during throughout ytd date begin beginning start starting end ending',
  'ended first second third fourth ever never always historic historical history',
  'january february march april june july august september october november december',
  'jan feb mar apr jun jul aug sep sept oct nov dec',
  'monday tuesday wednesday thursday friday saturday sunday christmas easter ramadan sallah',
  'will forecast forecasts predict prediction projection projected',
);

/**
 * Words that ask for a calculation or a comparison. One that no tagger used stops every answer. The
 * operations tagger has its own, longer list of what it understands.
 */
export const operationWords = set(
  'average mean median mode total sum add cumulative aggregate combine highest lowest higher lower',
  'high low maximum minimum peak top bottom best worst most least biggest smallest largest greatest',
  'rank ranking compare compared comparison versus than against difference gap delta change changed',
  'changes rise rises rose risen fall falls fell fallen increase increased decrease decreased grow',
  'grew grown growth drop dropped decline declined up down trend trends chart graph plot share',
  'proportion percent percentage ratio fraction deviation variance variation volatility correlation',
  'correlate regression percentile quartile range versus double doubled halve exceed exceeded',
  'above below under over more less fewer stable steady flat recover recovered index',
);

/** Words that say how final a figure is. Every answer with a figure states its status. */
export const statusWords = set(
  'provisional preliminary final revised confirmed unconfirmed official officially reported',
  'published unpublished',
);
