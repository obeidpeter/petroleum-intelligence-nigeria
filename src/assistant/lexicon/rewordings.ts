// Everyday sentences that say with their own words what the site has a name for: "gas that left the
// country" is gas exports. lexicon/synonyms.ts replaces words that mean the same everywhere. These
// need the words around them, and may put them in another order.
//
// Only add a sentence here that asks for exactly the same as the one it becomes. The patterns see
// the words after synonyms.ts, in lower case, with a comma or a full stop where a sentence has one.
// Only a group that starts with "(+" counts: the first of them is $1.

import { senders } from './words.ts';

const product = '(+gas|crude oil|crude|oil|petrol|diesel|lpg|cooking gas|condensate)';
const fuel = '(+petrol|diesel|lpg|cooking gas)';
const nation = '(nigeria|we|the country|our country)';
/** "How much gas we pump", "how much gas does Nigeria have coming out" */
const muchOf = (verbs: string) => `how much (+oil|crude oil|crude|gas) ${nation} (is )?(${verbs})`;
const muchComes = `how much (+oil|crude oil|crude|gas) (do |does |is )?${nation} (have |has |get |gets |got )?(coming|come|comes) (out|up)( of the (ground|wells?|fields?))?`;
const daily = '(every ?day|daily|(per|a|each) day)( now| today)?(?=[,.]|$)';
const abroad =
  '(other countries|foreign countries|another country|abroad|overseas|foreign buyers|outside( of)?( nigeria| the country| country)?)';
const local = '(domestic|local|nigerian|our( own)?)';
const month =
  '(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec)';
const changedBy =
  'drop|dropped|fall|fell|decline|declined|decrease|decreased|reduced|rise|rose|increase|increased|grew|went up|went down|go up|go down';
/** "The average of 2025", "the 2025 average", "its average". */
const anAverage =
  '(the |its |their )?((monthly |yearly |annual )?average|(20\\d\\d|last year|last years) (monthly |yearly |annual )?average)';
const alone = '(alone|by itself|by themselves|on (its|their) own)';
const ever = '(ever|once|at any time)';
const everBelow = `(has|have) (+.+?) ${ever} (been|gone|fallen|dropped|risen) (+below|under|above|over)`;
const best = '(+highest|best|peak|maximum|top|largest)';
const worst = '(+lowest|worst|minimum|smallest)';
/** "The record high for gas". */
const recordOf = (level: string) =>
  `(what|when) (is|was) the (all time|record|historic) (${level}) (for|of|in) (the )?(+.+?)(?= on this site| here|[,.]|$)`;
const thoseOf = '(those|that|the one|the figures?|the levels?) (of|in|for|from)';
const wholeMonth = '(for |in |over )?the (whole|entire|full) month( of)?';
const beyond = 'over|above|higher than|more than|less than|lower than|below|under|at least|at most';
const whole =
  'gross gas|total|gas|petrol|diesel|oil|crude|liquids|lpg|cooking gas|active rigs|rigs';
/** Where the name of a figure ends. */
const end = `(?= in | for | between | from | since | during | last | this | ${month}| \\d|[,.]|$)`;

/** "Were gas exports more than half of gross gas production": the part, the side and the whole. */
const beyondPart = (part: string) =>
  `(+(is|are|was|were) (?!it|that|this|there).+?) (+${beyond}) ${part} of (the )?(+(all )?(${whole}).*?)${end}`;

/** What stands behind a claim. */
const isSo =
  '(is|na) (it|this|that) (true|correct|right|so)|(did|have|has|do|does) (we|it|they|nigeria)|true or false|(is it |na |is )?(true )?(or )?(is |na )?(a )?lie';

/** "We dey pump", where synonyms.ts reads "dey" as "is". */
const doing = `(that |do |does |did )?(nigeria|we|our people|the country) (is |do |does |are |take |don |has |have )*`;
const using = '(use|used|burn|burnt|consume|consumed)';
const left = '(is |are )?(remain|remains|remaining|left|for ground|on ground|available)';
/** The people who buy gas at home. */
const buyers = '(market|customers?|buyers?|users?|consumers?)';
const inCountry = '(here|at home|locally|ourselves|(in|inside|within) (nigeria|the country))';
/** Who gets the gas that stays at home: three figures. */
const ofPower = '(the )?(power|electricity)( plants?| stations?| sector| companies| generation)?';
const ofIndustry =
  '(the )?(industry|industries|factories|manufacturers|industrial)( users?| buyers?| customers?)?';
const ofCommerce = '(the )?(commercial|commerce)( users?| buyers?| customers?| businesses)?';
const oneUser = `(${ofPower}|${ofIndustry}|${ofCommerce})`;
const allUsers = `(between |among |of )?${oneUser}(,| and| or) ${oneUser},?( and| or) ${oneUser}`;
const taking = '(gets?|takes?|uses?|receives?|got|took|is getting)';
const mostGas =
  '(the )?(more|most|(biggest|largest) share of( the)?) (of the )?gas( (every|each|a|per) day| daily| everyday)?';

/** "Going up", as people say it of a figure. */
const risingOr = (more: string) =>
  `(is|are|was|were) ${doing}(producing|pumping|making) ${more} (+oil|crude oil|crude|gas)( now| today| these days| lately)?(?=[,.]|$)`;
const flaringOr = (more: string) =>
  `(is|are) ${doing}(flaring|burning) ${more} gas( now| today| these days| lately)?(?=[,.]|$)`;

/**
 * The words that are read, and the patterns that they stand for. "$1" is the first group. An empty
 * first entry takes away words that say nothing about what is asked.
 */
const lines: readonly (readonly [to: string, ...from: string[]])[] = [
  // A short second question that the reply answers by itself
  [
    '',
    '(and |so )?(for |in )?(which|what) month (is|was|be) (it|that|this|the figure)( for| from| of)?$',
  ],
  [
    '',
    `(?<=\\b(${changedBy}|higher|lower|more|less|better|worse|above|below|than)\\b.*)(and |if so,? )?by how (much|many)( (is it|was it|exactly|please))?$`,
  ],
  // Behind "what do I need" it is a question of its own.
  [
    '',
    '(?<!\\b(what|which|who|where|when|how)\\b.*)(and )?how much (is |be )?(it|e|them|they)( is| be)?$',
  ],

  // "These days" is now, and no period of days.
  ['now', '(in )?(?<!\\b(of|in|on|for|which|are|all) )these days(?=[,.]|$)'],

  // What somebody says before the question
  [
    '',
    '^now that (the )?(\\w+ ){1,3}(is|are|has|have) (been |is )?(running|working|open|opened|started|producing|on stream|fixed|back|reopened),(?= (how|what|which|is|are|does|do) )',
    'i (only|just) (need|want) the (year|month|figure|number|average)( and (the |its )?(daily |monthly )?(average|figure|number|level))?$',
    '(?<=\\b(new|changed|change|updated?)\\b.*(site|page|website|here).*)since (yesterday|this morning|last week|last month|my last visit|i (last )?(came|visited|looked)( here)?)$',
  ],
  ['', '(?<=\\b(what|which|how much|how many)\\b.*)still(?= (come|comes|coming|imported|from)\\b)'],

  // Words around the question. What somebody said is asked as a claim.
  [
    'is it true that $1',
    `(?<=^|[,.] )((my|our|a|one) \\w+|(the )?(news|papers?|radio|tv|minister|government|headline|people)|people|they|somebody|someone|he|she|i)( \\w+)? (says?|said|say|claims?|claimed|insists?|swears?|reports?|reported|heard|read|told me|tell me)( that)?,? (?!.*\\b(what|how|which|who|when|where|why)\\b)(+.+?)([,.] (${isSo}))?$`,
    `^(?!.*\\b(what|how|which|who|when|where|is it)\\b.*[.,] )(+.+?)[,.]? (${isSo})$`,
  ],
  [
    '',
    `(?<=^|[.] )(my|our|a|one|the) \\w+ (said|says|told (me|us)|insists?)( that)?(?= [^.]+[.] .*\\b(what|how|which|who|when|where|why)\\b)`,
  ],
  // Which production is not said, so the reply asks.
  ['did $1 $2', `is it true that (+production) (+${changedBy})`],
  ['', 'with the sources?( too| also| as well)?$'],

  // "When did it last fall from one month to the next", "first pass 70,000 in one month"
  [
    '',
    `(?<=\\b(last|first|time)\\b.*)(from one month to (the next|another)|month on month|in (one|a|any) (single )?month)(?=[,.]|$)`,
  ],

  // Words for a figure
  // Gas has a volume here and no price, so the two have to be asked for apart.
  [
    'oil price and gas price',
    '(prices?|cost) (of|for) (the )?(crude oil|crude|oil) and (the )?(natural )?gas',
    '(prices?|cost) (of|for) (the )?(natural )?gas and (the )?(crude oil|crude|oil)',
    '(crude oil|crude|oil) and (natural )?gas prices?',
    'gas and (crude oil|crude|oil) prices?',
  ],
  ['$1 go above $2', '(+did .+?) (break|clear|breach|top) (+\\d\\S*)'],
  [
    'gas sales',
    'how much gas (was|is|has been|did (we|they|nigeria)|does nigeria|do we) (sold|sell)(?! (locally|domestic|at home|here|abroad|overseas|to|outside|inside|within|in (nigeria|the country)))',
  ],
  [
    'was $2 the highest month for $1',
    `did (+.+? (production|output|sales|exports|supply|price|flaring|flared)) peak in (+${month}( \\d{4})?)`,
  ],
  [
    'price of $1',
    '(the )?(retail|market|street|going|selling|current market) prices? (of|for) (+cooking gas|lpg|petrol|diesel|kerosene|fuel|cng)',
  ],
  ['$1', '(+flare|flared|flaring|burn|burnt|burned|burning) (off|away|up)(?! to)'],
  [
    '$1 barrels a day of $2',
    `(+\\d\\S* million|\\d\\S*) barrels of (+crude oil|crude) (a|per) day`,
  ],
  [
    '$1 was produced',
    '(+how much (crude oil|crude|oil|gas)) (came|comes|come|got|was taken|was pumped) out of the ground',
  ],
  [
    'when was the oil price $1',
    `when (was|did) (the |our |nigerian )?(crude oil|crude|oil) (at its |the |cost the )?(+highest|lowest)(?= ever| in | since |[,.]|$)(?! production)`,
  ],
  [
    'when was the oil price highest',
    `when (was|is) (the |our |nigerian )?(crude oil|crude|oil) (at its )?(most expensive|dearest|costliest)( ever)?`,
    `(the )?time (when |that )?(the )?(crude oil|crude|oil) price (was )?(high|highest) (pass|most|of all)`,
  ],
  [
    'when was the oil price lowest',
    `when (was|is) (the |our |nigerian )?(crude oil|crude|oil) (at its )?(cheapest|least expensive)( ever)?`,
  ],
  ['$1 price', `(+crude oil|crude|oil),? average price`],

  // Trade
  [
    'domestic gas sales higher than gas exports',
    `(nigerian|domestic|local|home) (buyers|customers|users) (took|take|bought|buy|got|get|received?|used?) more gas than (the )?(foreign|overseas|export) (ones|buyers|customers|users)`,
  ],
  [
    'which is higher, gas exports or domestic gas sales',
    `(do|does|did|is) (${nation} )?(sell|sells|sold|selling|send|sending) more gas (to )?(abroad|overseas|outside)( the country)? (or|than) (at home|here|locally|inside|in nigeria)`,
  ],
  ['$1 from domestic refineries', `${fuel} from (the |our )*${local} refineries`],
  [
    'what share of $1 supply is imported',
    `(is|are) (our |the |nigerian )*${fuel} (now |mostly |still )*(imported|foreign) or (is it )?(made|produced|refined|local|domestic)( here| locally| in nigeria| at home| inside)*`,
    `(is|are) (our |the |nigerian )*${fuel} (now |mostly |still )*(made|produced|refined|local|domestic)( here| locally| in nigeria| at home)* or (is it )?(imported|foreign)`,
  ],
  [
    '$1 exports',
    `${product} (that )?(has |have |is |was |been )*(left|leaves?|leaving|went out of|goes? out of|going out of|(sent|shipped|taken) out of) (the country|nigeria|our shores)`,
    `${product} (that )?(${nation} |them |is |was |did |does |do |has |have |been )*(sends?|sent|ships?|shipped|go|goes|going|went|sells?|sold|selling) (to )?${abroad}`,
  ],
  [
    'imported $1',
    `${fuel} (that )?(is |was |has )?(enters?|entered|comes?|came|coming|brought|bring|landed)( in| into (the country|nigeria))? from ${abroad}`,
    `imported ${fuel} (that )?(comes?|came|arrived|entered|landed)( in(?!to)(?= in | during | for |[,.]|$)| into (the country|nigeria))?`,
  ],
  [
    '$1 from domestic refineries',
    `${fuel} (that )?(is |was )?(supplied|made|produced|refined|delivered|provided) by (the )?((refineries|plants) (in|inside|within) (nigeria|the country)|${local} (refineries|plants))`,
    `${fuel} (that )?(is |was )?(made|refined) (in|inside|within) nigeria`,
  ],
  [
    'crude received by refineries',
    `(crude oil|crude) (that |which )?(do |does |did |is |was )?(the |${local} )*refineries (get|got|receive|received|take|took|were given)`,
    `(?<=(less|minus) )what (the |${local} )*refineries (get|got|receive|received|take|took|were given)`,
  ],
  [
    'domestic $1 as a share of $1 supply',
    `(share|percentage|proportion|percent) of (the )?${fuel}( supply)? (that )?(is |was |comes? |came |coming |supplied )*(from|by) (the )?${local} (refineries|plants|production)`,
  ],

  // The price of a barrel
  [
    'price of $1',
    'price (of|for) (a|one|1|the|each|every) barrel of (our |the |nigerian |nigerias )*(+crude oil|crude|oil|bonny light)',
  ],
  [
    'what was the oil price',
    '(what|how much) (was|is|did|does) (a|one|the|our|1) barrel( of (nigerian |our )?(crude oil|crude|oil|bonny light))? (selling|going|trading|sell|sold|costing|cost|go|fetch|fetching)( for| at)?',
  ],

  // Everyday sentences and Pidgin
  // What is used every day, or held in tanks, is petrol to people who say "fuel".
  [
    'how $1 petrol',
    `how (+(many|much)( litres?| days?)?( of)?) fuel(?= ${doing}${using}| ${doing}(get|got|have|hold)| ${left})`,
  ],
  [
    '$1 consumption',
    `how (many|much) (litres? of |litres? )?(+petrol|diesel) ${doing}${using}( (per|a|each|every) day| daily| everyday)?`,
  ],
  [
    'how many days of $1 are in stock',
    `how (many days|long) (can|will|would|could) (our |the |nigerias? )*(+petrol|diesel) (stocks? |reserves? )?last( us)?`,
    `(can|will|would|could) (our |the |nigerias? )(+petrol|diesel) (stocks? |reserves? )?last( us| long| for long)?(?=[,.]|$)`,
    `how many days? (of )?(+petrol|diesel) (${doing}(get|got|have|hold) )?${left}( (for|in) (the |our )?(country|nigeria))?`,
  ],
  [
    '$1 consumption and $2 consumption',
    `which (one )?(is |${doing})${using} (pass|more|most),? (+petrol|diesel) or (+petrol|diesel)`,
    `${doing}${using} more (+petrol|diesel) (than|or) (+petrol|diesel)`,
  ],
  [
    'domestic gas sales',
    `gas (that )?${doing}(sell|sold) (for |to )?(inside|within|in) (the |our )?(country|nigeria)`,
    `gas (that )?(${doing}|is |was )?(sell|sold|sales?|bought) (to |on |in |at )?(the |our )?(domestic |local |nigerian |home )${buyers}`,
    `gas (that )?(${doing}|is |was )?(sell|sold|sales?|bought) (to |by )(the )?${buyers} ${inCountry}`,
    `gas (that )?(do |did |does )?(the |our )?(domestic|local|nigerian|home) ${buyers} (buy|buys|bought|takes?|took|gets?|got|receives?|received|uses?|used)`,
  ],
  [
    'is gas exports higher than domestic gas sales',
    `(do|does|did) ${nation} export more gas than (we|it) (use|sell|keep|consume)s?( ${inCountry})?`,
  ],
  // The day that somebody asks for stays, because the site also has gas by the month.
  [
    'how much is $1 production a day',
    `${muchOf('pump|produce|bring out|make')} ${daily}`,
    `${muchComes} ${daily}`,
  ],
  [
    'how much is $1 production',
    `${muchOf('pump|produce|bring out|make')}( now| today)?(?=[,.]|$)`,
    `${muchComes}( now| today)?(?=[,.]|$)`,
  ],
  ['is $1 production going down', risingOr('less')],
  ['is $1 production going up', risingOr('more')],
  ['is gas flaring going down', flaringOr('less')],
  ['is gas flaring going up', flaringOr('more')],
  [
    'which $1 had the highest $3 $2',
    `(+month|year) ${doing}(+flare|produce|import|export|sell) (+gas|crude oil|crude|oil|petrol|diesel) pass( for| in)?`,
  ],
  [
    '$1 $2 production ever',
    `(+highest|lowest|biggest) (+oil|crude oil|crude|gas) (that )?(nigeria|we) (has |have |is |don )?ever (do|did|done|produce|produced|make|made|pump|reach|reached)`,
  ],
  [
    'how much is $1',
    '^(is|na) (the )?(+(\\w+ ){0,3}(registration|licen[cs]e|permit|application|form|inspection)) free( of charge)?$',
  ],
  [
    '',
    '^((you |this |nonsense |stupid |useless |foolish |dumb |rubbish )+(bot|app|assistant|robot|machine|thing|people)|idiot|mumu|fool)(?= (how|what|when|where|which|who|is|show|tell|give) )',
  ],
  ['', `(?<= stocks? )(do|does) ${nation} (have|has|get)( left| now| today)?(?=[,.]|$)`],
  [
    '$1 going down',
    '(+(is|are) (gas )?(flaring|production|oil production|gas production|petrol imports)) (reducing|decreasing|coming down|shrinking|getting (less|lower))',
  ],
  [
    '',
    `^(my|our) (\\w+ )?(${senders}) (needs?|wants?|asked (me )?for|is (asking|looking) for|said i should (get|find|check))(?= (the|how|what|a|crude|oil|gas|petrol|diesel) )`,
  ],
  // Supply is what was made at home and what was imported, so "most" is more than the other part.
  [
    'is domestic $1 more than $1 imports',
    `(is|does) (most|the majority) of (our |the |nigerian )?${fuel} (is |now )?(local|domestic|(made|produced|refined) (here|locally|in nigeria)|from (local|domestic|our own) refineries|come from (local|domestic) refineries)( now| today)?`,
  ],
  [
    'is $1 imports more than domestic $1',
    `(is|does) (most|the majority) of (our |the |nigerian )?${fuel} (is |still |now )*(imported|foreign|from (abroad|outside|imports?)|come from (abroad|outside|imports?))( now| today)?`,
    `(do|does|did) ${nation} (still |now )?import more ${fuel} than (we|it) (make|refine|produce)s?( here| locally| at home| ourselves| itself)?( now| today)?`,
    `(do|does|is) ${nation} (still |now )?import most of (our |its |the )?${fuel}( now| today)?`,
  ],
  [
    '',
    '(?<=(up|down|rising|falling|increasing|dropping|rise|fall|drop) )(lately|recently|these days|of late|now)(?=[,.]|$)',
  ],

  // What the figure is, and what it is not
  ['crude oil$1', `(?<!crude )oil(+( production| output)?) ${alone}`],
  [
    '$1',
    `(+${product}( production| output)?),? (only,? )?((and )?(please )?(leave|keep|take) (the )?condensate out|no condensate)`,
  ],
  [
    '',
    `((?<=\\b(total|altogether)\\b.*)|(?=.*\\bwhole\\b)),? (and )?not (the |a )?(daily|per day|a day)( one| rate| average| figure| number)?(?=[,.]|$)`,
  ],
  ['', `(?<=\\b(total|altogether|all)\\b.*)${wholeMonth}`],
  ['in total', wholeMonth],
  [
    'final',
    `(final|fixed|settled)( now| yet| already)?,? or (can|could|may|might|will) (it|they|this|that|these|the regulator|nuprc|nmdpra|somebody|someone) (still |yet |later )*(be )?(change|changed|revise|revised|correct|corrected)( it| them)?( later)?`,
    'equally (solid|firm|reliable|final|certain)',
  ],
  [
    'what is the source of $1',
    '(and )?who (measures?|counts?|records?|collects?|compiles?) (the |your |these |those )*(+.+?(figures?|numbers?|data|production|exports?|imports?|sales|prices?))( shown)?( here)?',
    'where (do |did |does )?(you|your|they|the site|this site) (carry|get|got|take|took|bring|find|found) (the |your |these |those )*(+.+?(figures?|numbers?|data)) from',
  ],
  ['what was $1', `how did (+.+?) (do|fare|perform)${end}`],
  [
    '$1 quarter $2$3 than the $4 quarter $2',
    '(+first|second|third|fourth) quarter (of )?(+\\d{4})(+.{0,40}?) than (in |during )?the (+first|second|third|fourth)(?! (quarter|half))',
  ],
  [
    'what was $1 compared to',
    '(is|are|was|were) (+.+?) (higher or lower|better or worse|more or less|up or down) than',
  ],
  [
    '$1 more',
    '(+grow|grew|grown|risen|rose|fell|fallen|increased|dropped|declined) (faster|quicker)',
  ],
  ['', 'at (some|any) (point|stage)'],
  [
    'was the domestic share of gas production $1',
    'did (the )?(domestic|home|local) market (take|get|have|receive) (the )?(+biggest|largest|highest|smallest|lowest) share of (the )?gas( produced| production| output)?',
  ],
  [
    'how much did oil production fall',
    `(?<=${month}.*${month}.*)how many barrels (a|per) day did ${nation} lose$`,
  ],
  [
    'what was oil production',
    'what (did|do|does|have|has) (our|nigerias?) (oil )?(wells|oilfields) (give|gave|given|yield|yielded|produce|produced)( us)?',
  ],
  ['how many', 'by how many(?= .+ (compared|than|against|from) )'],
  ['', '(?<=^.*)was (a |an )?(bad|good|poor|weak|strong|slow|great) month(?= for .+[.] )'],
  [
    'is $1 published yet',
    '(?<=^|[,.] )(how far, )?(+[^,.]+?) (don show|don comot|don commot)( yet)?(?=[,.]|$)',
  ],
  // The reply to a split that the site does not have gives the reason.
  [
    '$1 by state',
    '(and )?why (can not (i|we) (find|see|get)|(is|are) there no) (the |any )?(+.+?) (by|for each|for every|in each|per) state( (on|in) (this|the|your) (web ?site|site|page|map))?',
  ],
  [
    'with $1 $2',
    'that (keeps?|stores?|will keep|will store) (+[\\d.,]+) (+kg|kilograms?|kilos?|tonnes?|litres)',
  ],
  [
    'how do i find my first customer',
    'how (do|can|should) i (win|get|land|sign) (my|the|our|a) first (customer|client|buyer|contract)',
  ],
  [
    'how do i apply for $1',
    '(please )?(help|assist|guide) (me|us) (to )?(apply for|get|obtain) (+(an? |the )?.+? (licen[cs]e|permit|approval))',
  ],
  [
    'what does $1 mean',
    'what (does|do) (+.+?) mean (on|in) (an?|the|my|our|this|their|his|her) (\\w+ ){0,2}(invoice|receipt|bill|licen[cs]e|form|sign|document|report|letter|label|contract|news|paper|newspaper)',
  ],
  ['why is there no $1', '(and )?why can not (i|we) (find|see|get) (the |any |a )?(+.+)'],

  // One month that went the other way makes it a no.
  ...(
    [
      ['rise', '(climbing|rising|rise|growing|increasing|going up)'],
      ['fall', '(falling|fall|declining|dropping|sinking|going down)'],
    ] as const
  ).flatMap(([to, verb]) => {
    const was = `(is|was|were) (+.+?) ${verb} (all the way|steady|steadily|continuously|without a break|every month|month after month)`;
    return [
      [`did $1 ${to} every month $2`, `${was} (+from|in|during|between|since)`],
      [`did $1 ${to} every month in`, `${was} (right )?through`],
    ] as const;
  }),

  // Places
  [
    'when was first gas at $1',
    '(has|did) (the )?(+\\w+( \\w+){0,2}?) (ever |already |finally |yet )*(delivered?|achieved?|produced?|supply|supplied|reach(ed)?|had|have|seen?) (its |the )?first gas( yet| already)?',
    '(has|was|is) first gas (been )?(achieved|delivered|reached|produced) (at|from|in) (the )?(+\\w+)',
  ],
  [
    'is $1 operating',
    `is (the )?(+\\w+( pipeline| gas plant| plant)?) (link |line |project )?(already |now |finally )?(delivering|supplying|carrying|transporting|moving|flowing|pumping|processing) (gas|oil|crude|fuel)( (to|into) \\w+)?( already| yet| now)?(?=[?.]|$)`,
  ],
  [
    'which state has the most $1 plants',
    'where (is|are) (most )?(+(gas processing|gas|processing)) (infrastructure|plants|facilities|capacity) (mostly |mainly )?(concentrated|clustered)',
  ],

  // Highest and lowest
  ['highest $1 ever', recordOf('high|peak|maximum')],
  ['lowest $1 ever', recordOf('low|minimum')],
  ['$1 bonny light price', '(+highest|lowest|average) bonny light(?! price| crude)'],
  ['bonny light price', `bonny light(?= (in |for |last |this )?(${month}|month|year|\\d{4}))`],
  [
    'difference between the $1 and $2',
    `compare (the )?${best} (and|with|to|against) (the )?${worst}`,
    `compare (the )?${worst} (and|with|to|against) (the )?${best}`,
  ],
  [
    '$1 monthly $2$3',
    '(+largest|biggest|greatest|steepest|sharpest) (+drop|fall|decline|decrease|rise|increase|jump|change)(+.*?) from (one |a )?month to (the )?(next|following|other)( month| one)?',
  ],

  // Figures against a limit
  ['$1 as a share of $4 $2 $3 percent', beyondPart('(+\\d[\\d.]*) percent')],
  ['$1 as a share of $3 $2 50 percent', beyondPart('half')],
  ['$1 as a share of $3 $2 25 percent', beyondPart('a quarter')],
  [
    'how many months $1 was $2 $3',
    '(what is |what was )?(the )?number of months ((+in .+?|of .+?|since .+?) )?(with|when|where|that had) (+.+?) (was |is )?(+over|above|below|under|more|less|at least|at most)',
  ],
  [
    'did oil production reach $1',
    `(did|has|have|is it true that) ${nation} (ever |already |finally |really |don )?(hit|reach|reached|cross|crossed|touch|touched|pass|passed|made?|get to|got to) (+(\\d\\S*|one|two|three)( million| thousand)? barrels( of oil)?( a day| per day| daily)?)(?= in | for | this | last | at | ever|[,.]|$)`,
  ],
  ['was $1 $2', `${everBelow}(?= .+? (in|since|between|during|from) )`],
  [
    'did $1 $2',
    `did (+.+?) ${ever} (+reach|hit|pass|cross|exceed|go|fall|drop|rise|climb)(?= .+? (in|since|between|during|from) )`,
  ],
  ['was $1 ever $2', everBelow],

  [
    'was $1 revised',
    'by how much (was|were|is|has|have) (+.+?) (been )?(revised|corrected|changed later)',
  ],

  // One figure against another
  [
    'how much higher was $1 than $2',
    'by how much (did|do|does|has|have) (+.+?) (exceed(ed)?|top(ped)?|beat|outstrip(ped)?|surpass(ed)?|outpaced?)',
  ],
  [
    'lower than in',
    `(fall|fell|fallen|drop|dropped|go|gone|went|sink|slip) (below|under) ${thoseOf}`,
  ],
  ['higher than in', `(rise|rose|risen|climb|climbed|go|gone|went) (above|over) ${thoseOf}`],
  // "Is it below the 2025 average": an average is no limit, but another figure.
  ['higher than $1', `(above|over) (+${anAverage})`],
  ['lower than $1', `(below|under) (+${anAverage})`],
  [
    'how much did $1 fall',
    `how many (+active rigs|rigs) (did ${nation} |have ${nation} |has ${nation} |were )(lose|lost|shed)`,
  ],

  // Fees
  [
    'pressure test for an lpg plant',
    '(pressure test|pressure testing)( of| on| for)? (an? |the |my |our )?(lpg|gas|cooking gas)( storage)? tanks?',
  ],
  [
    'pressure test fee for an lpg plant',
    'pressure test (fee|cost|price) (for|of) (an? )?lpg tanks?',
  ],
  ['cheapest', 'least (costly|expensive)'],
  [
    '$1 litres filling station',
    '(+\\d+) (litres?|l) (petrol|fuel|diesel) (filling )?(station|outlet)',
  ],

  // The best and the worst
  [
    'which is more',
    '((is|na) )?which (one |gas |of them )?(is )?(plenty|more|bigger|higher|large) pass( for nigeria)?',
  ],
  [
    'which $1 had the $2 $3',
    '(which|what) (+year|month) (is |was |be |has been )(the |our )*(+highest|lowest) (year |month |one )?(for|in|of) (the |our |nigerias? )*(+(crude oil|crude|oil|gas|condensate|petrol|diesel)( production| exports| sales| supply| flaring)?)(?= in | since | from | between |[,.]|$)',
  ],
  [
    'which $1 had the lowest $2',
    '(which|what) (+year|month) (is |was |be |has been )(the |our )*(worst|poorest|weakest) (year |month |one )?(for|in|of) (the |our |nigerias? )*(+(crude oil|crude|oil|gas|condensate) production)',
  ],
  [
    'which $1 had the highest $2',
    '(which|what) (+year|month) (is |was |be |has been )(the |our )*(best|strongest) (year |month |one )?(for|in|of) (the |our |nigerias? )*(+(crude oil|crude|oil|gas|condensate) production)',
  ],
  [
    'which month had the lowest $1 in $2',
    '((someone|somebody|they|people|he|she|i) (told me|heard|read|said|say) )?(that )?(our |the |nigerias? )*(+(gas|crude oil|crude|oil|petrol|diesel|lpg|condensate) (exports?|sales|production|supply|imports?)) (crashed|collapsed|plunged|fell|dropped|sank|went down) (badly |sharply |a lot )?in one month (in|of|during) (+20\\d\\d)( and [^.,]+)?[.,] (and )?(which|what) month (was|is) (it|that)( and how (bad|low|much|far)( was it)?)?',
  ],
  [
    '$1 $3 $2',
    '(the )?(+highest|lowest) (+price) (that )?(the |our |nigerias? )*(+bonny light|crude oil|crude|oil) (has |have |had )?(ever )?(dropped|fallen|gone|risen|climbed|been|reached|reach|hit|got|fell|rose|went)( down| up)?( to| at)?(?= in | since | from | between |[,.]|$)',
  ],
  [
    '$1 $2',
    '(the )?(+highest|lowest) (level |point |figure )?(that )?(the |our |nigerias? )*(+(crude oil|crude|oil|gas|petrol|diesel) (production|exports|sales|supply|imports)|gas flaring|petrol consumption) (has |have |had )?(ever )?(dropped|fallen|gone|risen|climbed|been|reached|reach|hit|got|fell|rose|went)( down| up)?( to| at)?(?= in | since | from | between |[,.]|$)',
  ],
  [
    'in $1 and $2',
    '(in |for )?(+20\\d\\d),? and (is|was|has|how about|what about) (+20\\d\\d) (been |is )?((looking|doing|going|any) )*(better|worse|higher|lower|up|down)( so far| now| than (that|it))?$',
  ],

  // Rigs at work
  [
    'how many active rigs $1',
    'how many rigs (is |are |do |we )*(drill|drilling|working|running|at work|busy)( for (nigeria|the country))?( (+now|today|currently|right now))?',
  ],
  [
    'and is it more than $1',
    'and (is )?(it|e|that) (is )?(better|more|higher|plenty) (pass|than) (+last (year|month))',
  ],

  // Licences by the year in which they end
  [
    'how many licences and leases expire $1',
    'how many (oil |gas |petroleum |oil and gas )?(licen[cs]es and leases|licen[cs]es or leases|leases and licen[cs]es|licen[cs]es|leases) (will |are going to |are due to |is |are |do |to )*(run out|running out|ends?|expiring|lapse|finish|end) (+(in|by|during|before) 20\\d\\d)',
  ],

  // Who gets the gas
  ...(
    [
      ['gas to power or gas to industry', ofPower, ofIndustry],
      ['gas to power or gas to commercial', ofPower, ofCommerce],
      ['gas to industry or gas to commercial', ofIndustry, ofCommerce],
    ] as const
  ).map(
    ([both, one, other]) =>
      [
        `which is higher, ${both}`,
        `(which|who) ${taking} more gas[,.]? ${one} (or|and) ${other}`,
        `(does|do|did) ${one} (get|take|use|receive|have) more gas than ${other}`,
      ] as const,
  ),
  [
    'gas to power and gas to industry and gas to commercial',
    `${allUsers}[,.]? (which( one)?|who) ${taking} ${mostGas}`,
    `(which( one)?|who) ${taking} ${mostGas}[,.]? ${allUsers}`,
    `how much gas (goes|is going|went|is sold|is supplied|is delivered) to ${allUsers}`,
  ],
  [
    'associated gas',
    '(the )?(one |gas )(wey |that |which )?(is |do |does )?(come|comes|coming|came|produced) (out )?(together |along )?with (the )?(crude oil|crude|oil)',
  ],
  [
    'non-associated gas',
    '(the )?(one |gas )(wey |that |which )?(is |do |does )?(come |comes |coming |came |produced )?(out )?from (the )?gas[ -]?(only )?(wells?|fields?|reservoirs?)( alone| only)?',
  ],
  ...(
    [
      ['gas flared', '(flared|burnt|burned)'],
      ['gas exports', '(exported|sold abroad)'],
    ] as const
  ).map(
    ([to, verb]) =>
      [
        `was ${to} as a share of gross gas $1 $2`,
        `(was|were|is|are|did) (+(more|less) than|over|under|above|below|at least|at most) (+[\\d.]+ percent) of (the |all |our )*gas (production )?(that )?(was |is )?${verb}`,
      ] as const,
  ),

  // Fuel, asked for by what people do with it
  [
    '$1 consumption',
    `how (many|much) (litres? of |litres? )?(the )?(+petrol|diesel|aviation fuel|jet fuel) (is |are |was |were |be )+${using}( in nigeria| nationwide)?( (per|a|each|every) day| daily| everyday)?`,
  ],
  [
    'how many days of $1 are in stock',
    'if (the )?(+petrol|diesel|aviation fuel|jet fuel|lpg|cooking gas) (imports? |supply |supplies )?(stops?|stopped|ends?|is cut off) (coming( in)?|arriving|entering)?( today| now| tomorrow)?,? (how many days|how long|for how long) (would|will|could|can|does|do) .*last',
  ],
  [
    'how much $1 is supplied a day',
    `how much (+petrol|diesel|aviation fuel|jet fuel|lpg|cooking gas) (does|do|did|is) ${nation} (get|receive|gets|getting)( in)? (a|per|each|every|one) day`,
  ],
  ['and how much is imported', 'and how much of (that|it|this) (is|was) imported'],

  [
    'how much is cac registration for $1 share capital',
    '((what|how much) (is|was) )?(the )?(cost|fee|price|charge) (to|of|for) (cac registration|register(ing)? (a |my |our )?(new )?(limited )?company)( (at|with|by) (the )?cac)? (with|for|at) (an? )?(+[\\d.]+( million)?)( naira)? (of )?(share )?capital(,? for (an? )?(\\w+ ){0,3}(servicing|services?|business|company|trading|supply|firm))?',
  ],

  [
    'from $1 to $2',
    'since (+20\\d\\d),?\\.? (and )?(compared?|versus|against)( it| that| this| them)?( with| to| against)? (+20\\d\\d)( for (me|us))?',
  ],

  // Parts
  [
    'what percentage of $1',
    'how much of (+.+?),? (in|as)( a| the)? (percent|percentage)(?= in | during |[,.]|$)',
  ],
  [
    '$1 as a share of $2',
    `(share|percentage|proportion|fraction) of (+.+?) in (+(total|all|gross|overall|the total|the whole) .+?)${end}`,
  ],
  [
    ' without $1',
    `,? (+${month}( \\d{4})?|\\d{4}) (is |was )?(excluded|left out|not included|not counted|omitted)`,
  ],
];

const inFull = (pattern: string) => pattern.replace(/\((?![?+])/g, '(?:').replaceAll('(+', '(');

export const rewordings: readonly (readonly [pattern: RegExp, to: string])[] = lines.flatMap(
  ([to, ...from]) =>
    from.map((it) => [new RegExp(`(?<=^|[ ,.])${inFull(it)}(?=[ ,.]|$)`, 'd'), to] as const),
);
