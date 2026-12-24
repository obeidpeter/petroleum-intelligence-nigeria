// Everyday sentences that say with their own words what the site has a name for: "gas that left the
// country" is gas exports. lexicon/synonyms.ts replaces words that mean the same everywhere. These
// need the words around them, and may put them in another order.
//
// Only add a sentence here that asks for exactly the same as the one it becomes. The patterns see
// the words after synonyms.ts, in lower case, with a comma or a full stop where a sentence has one.

const product = '(gas|crude oil|crude|oil|petrol|diesel|lpg|cooking gas|condensate)';
const fuel = '(petrol|diesel|lpg|cooking gas)';
const nation = '(?:nigeria|we|the country|our country)';
const abroad =
  '(?:other countries|foreign countries|another country|abroad|overseas|foreign buyers|outside(?: of)?(?: nigeria| the country| country)?)';
const local = '(?:domestic|local|nigerian|our(?: own)?)';
const month =
  '(?:january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec)';
const changedBy =
  'drop|dropped|fall|fell|decline|declined|decrease|decreased|reduced|rise|rose|increase|increased|grew|went up|went down|go up|go down';
/** "The average of 2025", "the 2025 average", "its average". */
const anAverage =
  '(?:the |its |their )?(?:(?:monthly |yearly |annual )?average|(?:20\\d\\d|last year|last years) (?:monthly |yearly |annual )?average)';
/** Where the name of a figure ends. */
const end = `(?= in | for | between | from | since | during | last | this | ${month}| \\d|[,.]|$)`;

/** "We dey pump", where synonyms.ts reads "dey" as "is". */
const doing = `(?:that |do |does |did )?(?:nigeria|we|our people|the country) (?:is |do |does |are |take |don |has |have )*`;
/** "Going up", as people say it of a figure. */
const risingOr = (more: string) =>
  `(?:is|are|was|were) ${doing}(?:producing|pumping|making) ${more} (oil|crude oil|crude|gas)(?: now| today| these days| lately)?(?=[,.]|$)`;
const flaringOr = (more: string) =>
  `(?:is|are) ${doing}(?:flaring|burning) ${more} gas(?: now| today| these days| lately)?(?=[,.]|$)`;

/**
 * The words that are read, and the patterns that they stand for. "$1" is the first group. An empty
 * first entry takes away words that say nothing about what is asked.
 */
const lines: readonly (readonly [to: string, ...from: string[]])[] = [
  // Words around the question. What somebody said is asked as a claim.
  [
    'is it true that $1',
    `(?<=^|[,.] )(?:my \\w+|(?:the )?(?:news|papers?|radio|tv|minister|government|people)|people|they|somebody|someone|he|she|i)(?: \\w+)? (?:says?|said|claims?|claimed|reports?|reported|heard|read|told me|tell me)(?: that)?,? (?!.*\\b(?:what|how|which|who|when|where|why)\\b)(.+?)(?:[,.] (?:is (?:it|this|that) (?:true|correct|right|so)|true or false|(?:is it )?a lie))?$`,
    '^(?!.*\\b(?:what|how|which|who|when|where|is it)\\b.*[.,] )(.+?)[,.]? (?:is (?:it|this|that) (?:true|correct|right)|true or false|(?:is it |na )?true or (?:a )?lie)$',
  ],
  // Which production is not said, so the reply asks.
  ['did $1 $2', `is it true that (production) (${changedBy})`],
  ['', '(?:please )?(?:help me |assist me )?with the source(?: too| also| as well)?$'],

  // Trade
  [
    '$1 exports',
    `${product} (?:that )?(?:has |have |is |was |been )*(?:left|leaves?|leaving|went out of|goes? out of|going out of|(?:sent|shipped|taken) out of) (?:the country|nigeria|our shores)`,
    `${product} (?:that )?(?:${nation} |them |is |was |did |does |do |has |have |been )*(?:sends?|sent|ships?|shipped|go|goes|going|went|sells?|sold|selling) (?:to )?${abroad}`,
  ],
  [
    'imported $1',
    `${fuel} (?:that )?(?:is |was |has )?(?:enters?|entered|comes?|came|coming|brought|bring|landed)(?: in| into (?:the country|nigeria))? from ${abroad}`,
    `imported ${fuel} (?:that )?(?:comes?|came|arrived|entered|landed)(?: in(?!to)(?= in | during | for |[,.]|$)| into (?:the country|nigeria))?`,
  ],
  [
    '$1 from domestic refineries',
    `${fuel} (?:that )?(?:is |was )?(?:supplied|made|produced|refined|delivered|provided) by (?:the )?(?:(?:refineries|plants) (?:in|inside|within) (?:nigeria|the country)|${local} (?:refineries|plants))`,
    `${fuel} (?:that )?(?:is |was )?(?:made|refined) (?:in|inside|within) nigeria`,
  ],
  [
    'crude received by refineries',
    `(?:crude oil|crude) (?:that |which )?(?:do |does |did |is |was )?(?:the |${local} )*refineries (?:get|got|receive|received|take|took|were given)`,
    `(?<=(?:less|minus) )what (?:the |${local} )*refineries (?:get|got|receive|received|take|took|were given)`,
  ],
  [
    'domestic $1 as a share of $1 supply',
    `(?:share|percentage|proportion|percent) of (?:the )?${fuel}(?: supply)? (?:that )?(?:is |was |comes? |came |coming |supplied )*(?:from|by) (?:the )?${local} (?:refineries|plants|production)`,
  ],

  // The price of a barrel
  [
    'what was the oil price',
    '(?:what|how much) (?:was|is|did|does) (?:a|one|the|our|1) barrel(?: of (?:nigerian |our )?(?:crude oil|crude|oil|bonny light))? (?:selling|going|trading|sell|sold|costing|cost|go|fetch|fetching)(?: for| at)?',
  ],

  // Everyday sentences and Pidgin
  [
    '$1 consumption',
    `how (?:many|much) (?:litres? of |litres? )?(petrol|diesel) ${doing}(?:use|used|burn|burnt|consume|consumed)(?: (?:per|a|each|every) day| daily| everyday)?`,
  ],
  [
    'petrol consumption',
    `how (?:many|much) (?:litres? of |litres? )?fuel ${doing}(?:use|used|burn|burnt|consume|consumed)(?: (?:per|a|each|every) day| daily| everyday)?`,
  ],
  [
    'how many days of $1 are in stock',
    `how (?:many days|long) (?:can|will|would|could) (?:our |the |nigerias? )*(petrol|diesel) (?:stocks? |reserves? )?last(?: us)?`,
    `(?:can|will|would|could) (?:our |the |nigerias? )(petrol|diesel) (?:stocks? |reserves? )?last(?: us| long| for long)?(?=[,.]|$)`,
    `how many days? (?:of )?(petrol|diesel) (?:${doing}(?:get|got|have|hold) )?(?:is |are )?(?:remain|remains|remaining|left|for ground|on ground|available)(?: (?:for|in) (?:the |our )?(?:country|nigeria))?`,
  ],
  [
    'how many days of petrol are in stock',
    `how many days? (?:of )?fuel (?:${doing}(?:get|got|have|hold) )?(?:is |are )?(?:remain|remains|remaining|left|for ground|on ground|available)(?: (?:for|in) (?:the |our )?(?:country|nigeria))?`,
  ],
  [
    'which $1 had the highest $3 $2',
    `(month|year) ${doing}(flare|produce|import|export|sell) (gas|crude oil|crude|oil|petrol|diesel) pass(?: for| in)?`,
  ],
  [
    '$1 consumption and $2 consumption',
    `which (?:one )?${doing}(?:use|burn|consume) (?:pass|more|most),? (petrol|diesel) or (petrol|diesel)`,
    'which (?:one )?is (?:used|consumed) (?:more|most),? (petrol|diesel) or (petrol|diesel)',
    `(?:do|does) ${doing}(?:use|burn|consume) more (petrol|diesel) (?:than|or) (petrol|diesel)`,
  ],
  [
    'domestic gas sales',
    `gas (?:that )?${doing}(?:sell|sold) (?:for |to )?(?:inside|within|in) (?:the |our )?(?:country|nigeria)`,
  ],
  [
    'how much is $1 production',
    `how much (oil|crude oil|crude|gas) ${nation} (?:is )?(?:pump|produce|bring out|make)(?: every ?day| daily| (?:per|a|each) day| now| today)?(?=[,.]|$)`,
  ],
  [
    '$1 $2 production ever',
    `(highest|lowest|biggest) (oil|crude oil|crude|gas) (?:that )?(?:nigeria|we) (?:has |have |is |don )?ever (?:do|did|done|produce|produced|make|made|pump|reach|reached)`,
  ],
  [
    'how much is $1',
    '^(?:is|na) (?:the )?((?:\\w+ ){0,3}(?:registration|licen[cs]e|permit|application|form|inspection)) free(?: of charge)?$',
  ],
  [
    '',
    '^(?:(?:you |this |nonsense |stupid |useless |foolish |dumb |rubbish )+(?:bot|app|assistant|robot|machine|thing|people)|idiot|mumu|fool)(?= (?:how|what|when|where|which|who|is|show|tell|give) )',
  ],
  ['', `(?<= stocks? )(?:do|does) ${nation} (?:have|has|get)(?: left| now| today)?(?=[,.]|$)`],
  ['is $1 production going down', risingOr('less')],
  ['is $1 production going up', risingOr('more')],
  ['is gas flaring going down', flaringOr('less')],
  ['is gas flaring going up', flaringOr('more')],
  [
    '$1 going down',
    '((?:is|are) (?:gas )?(?:flaring|production|oil production|gas production|petrol imports)) (?:reducing|decreasing|coming down|shrinking|getting (?:less|lower))',
  ],
  [
    'worst $1 for flaring',
    '(?:which|what) (month|year) (?:was|is) (?:the )?worst (?:for|in|of) (?:gas )?flaring',
  ],
  [
    '',
    '^(?:my|our) (?:\\w+ )?(?:boss|oga|teacher|lecturer|supervisor|professor|manager|director|editor|client|friend|school|office|company) (?:needs?|wants?|asked (?:me )?for|is asking for|is looking for|said i should (?:get|find|check))(?= (?:the|how|what|a|crude|oil|gas|petrol|diesel) )',
  ],
  // Supply is what was made at home and what was imported, so "most" is more than the other part.
  [
    'is domestic $1 more than $1 imports',
    `(?:is|does) (?:most|the majority) of (?:our |the |nigerian )?${fuel} (?:is |now )?(?:local|domestic|(?:made|produced|refined) (?:here|locally|in nigeria)|from (?:local|domestic|our own) refineries|come from (?:local|domestic) refineries)(?: now| today)?`,
    `(?:do|does|is) ${nation} (?:now )?(?:make|refine|produce) most of (?:our |its |the )?${fuel}(?: here| locally| at home| ourselves| itself)?(?: now| today)?`,
  ],
  [
    'is $1 imports more than domestic $1',
    `(?:is|does) (?:most|the majority) of (?:our |the |nigerian )?${fuel} (?:is |still |now )*(?:imported|foreign|from (?:abroad|outside|imports?)|come from (?:abroad|outside|imports?))(?: now| today)?`,
    `(?:do|does|did) ${nation} (?:still |now )?import more ${fuel} than (?:we|it) (?:make|refine|produce)s?(?: here| locally| at home| ourselves| itself)?(?: now| today)?`,
    `(?:do|does|is) ${nation} (?:still |now )?import most of (?:our |its |the )?${fuel}(?: now| today)?`,
  ],
  [
    '',
    '(?<=(?:up|down|rising|falling|increasing|dropping|rise|fall|drop) )(?:lately|recently|these days|of late|now)(?=[,.]|$)',
  ],

  // Highest and lowest
  [
    'highest $1 ever',
    '(?:what|when) (?:is|was) the (?:all time|record|historic) (?:high|peak|maximum) (?:for|of|in) (?:the )?(.+?)(?= on this site| here|[,.]|$)',
  ],
  [
    'lowest $1 ever',
    '(?:what|when) (?:is|was) the (?:all time|record|historic) (?:low|minimum) (?:for|of|in) (?:the )?(.+?)(?= on this site| here|[,.]|$)',
  ],
  ['$1 bonny light price', '(highest|lowest|average) bonny light(?! price| crude)'],
  ['bonny light price', `bonny light(?= (?:in |for |last |this )?(?:${month}|month|year|\\d{4}))`],
  [
    'difference between the $1 and $2',
    'compare (?:the )?(highest|best|peak|maximum|top|largest) (?:and|with|to|against) (?:the )?(lowest|worst|minimum|smallest)',
    'compare (?:the )?(lowest|worst|minimum|smallest) (?:and|with|to|against) (?:the )?(highest|best|peak|maximum|top|largest)',
  ],
  [
    '$1 monthly $2$3',
    '(largest|biggest|greatest|steepest|sharpest) (drop|fall|decline|decrease|rise|increase|jump|change)(.*?) from (?:one |a )?month to (?:the )?(?:next|following|other)(?: month| one)?',
  ],

  // Figures against a limit
  [
    'how many months $1 was $2 $3',
    '(?:what is |what was )?(?:the )?number of months (?:(in .+?|of .+?|since .+?) )?(?:with|when|where|that had) (.+?) (?:was |is )?(over|above|below|under|more|less|at least|at most)',
  ],
  [
    'did oil production reach $1',
    `(?:did|has|have|is it true that) ${nation} (?:ever |already |finally |really |don )?(?:hit|reach|reached|cross|crossed|touch|touched|pass|passed|made?|get to|got to) (\\d\\S*(?: million| thousand)? barrels(?: of oil)?(?: a day| per day| daily)?)(?= in | for |[,.]|$)`,
  ],
  [
    'was $1 $2',
    '(?:has|have) (.+?) (?:ever|once|at any time) (?:been|gone|fallen|dropped|risen) (below|under|above|over)(?= .+? (?:in|since|between|during|from) )',
  ],
  [
    'did $1 $2',
    'did (.+?) (?:ever|once|at any time) (reach|hit|pass|cross|exceed|go|fall|drop|rise|climb)(?= .+? (?:in|since|between|during|from) )',
  ],
  [
    'was $1 ever $2',
    '(?:has|have) (.+?) (?:ever|once|at any time) (?:been|gone|fallen|dropped|risen) (below|under|above|over)',
  ],

  [
    'was $1 revised',
    'by how much (?:was|were|is|has|have) (.+?) (?:been )?(?:revised|corrected|changed later)',
  ],

  // One figure against another
  [
    'how much higher was $1 than $2',
    'by how much (?:did|do|does|has|have) (.+?) (?:exceed(?:ed)?|top(?:ped)?|beat|outstrip(?:ped)?|surpass(?:ed)?|outpaced?)',
  ],
  [
    'lower than in',
    '(?:fall|fell|fallen|drop|dropped|go|gone|went|sink|slip) (?:below|under) (?:those|that|the one|the figures?|the levels?) (?:of|in|for|from)',
  ],
  [
    'higher than in',
    '(?:rise|rose|risen|climb|climbed|go|gone|went) (?:above|over) (?:those|that|the one|the figures?|the levels?) (?:of|in|for|from)',
  ],
  // "Is it below the 2025 average": an average is no limit, but another figure.
  ['higher than $1', `(?:above|over) (${anAverage})`],
  ['lower than $1', `(?:below|under) (${anAverage})`],
  [
    'how much did $1 fall',
    `how many (active rigs|rigs) (?:did ${nation} |have ${nation} |has ${nation} |were )(?:lose|lost|shed)`,
  ],
  [
    'how much did $1 rise',
    `how many (active rigs|rigs) (?:did ${nation} |have ${nation} |has ${nation} )(?:gain|gained|add|added)`,
  ],

  // Fees
  [
    'pressure test for an lpg plant',
    '(?:pressure test|pressure testing)(?: of| on| for)? (?:an? |the |my |our )?(?:lpg|gas|cooking gas)(?: storage)? tanks?',
  ],
  [
    'pressure test fee for an lpg plant',
    'pressure test (?:fee|cost|price) (?:for|of) (?:an? )?lpg tanks?',
  ],
  ['cheapest', 'least (?:costly|expensive)'],
  [
    '$1 litres filling station',
    '(\\d+) (?:litres?|l) (?:petrol|fuel|diesel) (?:filling )?(?:station|outlet)',
  ],

  // Parts
  [
    'what percentage of $1',
    'how much of (.+?),? (?:in|as)(?: a| the)? (?:percent|percentage)(?= in | during |[,.]|$)',
  ],
  [
    '$1 as a share of $2',
    `(?:share|percentage|proportion|fraction) of (.+?) in ((?:total|all|gross|overall|the total|the whole) .+?)${end}`,
  ],
  [
    ' without $1',
    `,? (${month}(?: \\d{4})?|\\d{4}) (?:is |was )?(?:excluded|left out|not included|not counted|omitted)`,
  ],
];

export const rewordings: readonly (readonly [pattern: RegExp, to: string])[] = lines.flatMap(
  ([to, ...from]) =>
    from.map((pattern) => [new RegExp(`(?<=^|[ ,.])${pattern}(?=[ ,.]|$)`, 'd'), to] as const),
);
