// Ordinary words by what they do in a question. A word in none of these lists, and in no name, is
// one that the assistant did not understand. Which words an answer may leave out is not decided
// here but in filler.ts, as whole phrases.

const set = (...lines: string[]): ReadonlySet<string> => new Set(lines.join(' ').split(' '));

/** Words of politeness and address. They change nothing, wherever they stand. */
export const politeWords = set(
  'please kindly thanks thank sorry okay ok hello hi hey dear sir madam ma chairman boss oga',
  'sha sef jare abi nko na o ooh oh yes yeah',
);

/**
 * Other names for "a figure". They add nothing to the name of a measure. "Rate" and "value" do:
 * the flaring rate is a share, and the value of exports is money. "Record" is missing, because a
 * record output is the highest one.
 */
export const figureWords = set(
  'figure figures number numbers data datum level levels amount amounts volume volumes statistic',
  'statistics stat stats reading readings records result results information info details report',
  'reports',
);

/**
 * Small words that may stand between the words of one name: "how much oil did the country
 * produce". This does not mean that an answer may leave them out, see filler.ts. A misspelt word is
 * never read as one of them either, because "Shell" is not "shall".
 */
export const smallWords: ReadonlySet<string> = new Set([
  ...politeWords,
  ...figureWords,
  ...set(
    'a an the this that these those some any each all both such i me my mine we us our ours you',
    'your yours he him his she her it its they them their one ones there here',
    'is are was were be been being am do does did done have has had having can could would should',
    'may might must shall what which much many',
    'of for in on at to from with about as into and or also so then but',
    'just only exactly really actually still nigeria nigerian nigerians country nation national',
  ),
]);

/** Prepositions. The word after one says more about the subject: "by Shell", "in the north". */
export const linkingWords = set(
  'of for in on at to from with about as into by per via near around inside outside within without',
  'among through across between',
);

/**
 * The only small words that a misspelt word may be read as. Any other one would make an unknown
 * word disappear: "Mary" is not "many".
 */
export const correctableFillers = set('what which where when please nigeria figure figures');

/** Words that always speak of time. One that no tagger used stops every answer about figures. */
const clearTimeWords = set(
  'week weeks weekly fortnight monthly quarter quarters quarterly',
  'halves year years yearly annual annually decade decades century weekend',
  'today tonight yesterday tomorrow now nowadays currently current latest newest recent recently',
  'previously upcoming future ago since ytd historical',
  'january february march april june july august september october november december',
  'jan feb mar apr jun jul aug sep sept oct nov dec',
  'monday tuesday wednesday thursday friday saturday sunday christmas easter ramadan sallah',
  'will forecast forecasts predict prediction projection projected',
);

/**
 * Words that speak of time only next to a date or a measure: "early 2026", "first gas". Elsewhere
 * they are ordinary: "how do I start", "my first customer", "months of working capital".
 */
export const looseTimeWords = set(
  'day days daily month months half season last previous past next coming earlier early later late',
  'until till before after during throughout date begin beginning start starting end ending ended',
  'first second third fourth ever never always historic history',
);

export const timeWords: ReadonlySet<string> = new Set([...clearTimeWords, ...looseTimeWords]);

/** Words that always ask for a calculation. One that nobody used stops every answer. */
const clearOperationWords = set(
  'average mean median total sum cumulative aggregate highest lowest higher lower biggest smallest',
  'largest greatest ranking compare compared comparison versus difference trend trends proportion',
  'ratio deviation variance variation volatility correlation correlate regression percentile',
  'quartile double doubled halve exceed exceeded',
);

/**
 * Words that ask for a calculation only in some places: "the minimum distance between stations",
 * "top up a cylinder", "peak shaving", "a 0.5 percent levy". The operations tagger looks at the
 * words around them. One that it left alone stops every answer with a figure, but no loose reply.
 */
export const looseOperationWords = set(
  'mode add combine high low maximum minimum peak record top bottom best worst most least rank than',
  'against gap delta change changed changes rise rises rose risen fall falls fell fallen increase',
  'increased decrease decreased grow grew grown growth drop dropped decline declined up down chart',
  'graph plot share percent percentage fraction range above below under over more less fewer stable',
  'steady flat recover recovered index',
);

/** Words for a figure that goes up, and for one that goes down. For lists such as "in|on|at". */
export const rise =
  'rise|rises|rose|risen|increase|increases|increased|grow|grows|grew|grown|growth|climb|climbed|jump|jumped|surge|surged|spike|spiked|improve|improved|gain|gained';
export const fall =
  'fall|falls|fell|fallen|drop|drops|dropped|decrease|decreases|decreased|decline|declines|declined|reduce|reduced|reduction|shrink|shrank|shrunk|dip|dipped|slump|slumped|crash|crashed|plunged';

/** The operations tagger has its own, longer list of what it understands. */
export const operationWords: ReadonlySet<string> = new Set([
  ...clearOperationWords,
  ...looseOperationWords,
]);

/** Words that say how final a figure is. Every answer with a figure states its status. */
export const statusWords = set(
  'provisional preliminary final revised confirmed unconfirmed official officially reported',
  'published unpublished',
);

/**
 * What can be counted or measured about a product, besides what happens to it (wordFamilies in
 * synonyms.ts). "How much is petrol" asks for a price, and "how much is the petrol stock" does not.
 */
export const quantityWords = set(
  'stock stocks capacity intake losses loss demand rate rates share value price prices days count',
  'received shrinkage shrunk',
);

/** Whom people speak of beside a question. For lists such as "in|on|at". */
export const kin =
  'husband|wife|father|mother|dad|mum|mom|papa|mama|brother|sister|son|daughter|uncle|aunt|aunty|cousin|friend|neighbou?r|boss|oga|child|children|family|people|parents|pikin';
/** Those who want to know something, and send somebody to ask. */
export const senders = `${kin}|manager|director|editor|teacher|lecturer|professor|supervisor|client`;
