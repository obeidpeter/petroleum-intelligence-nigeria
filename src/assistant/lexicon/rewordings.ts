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
/** Where the name of a figure ends. */
const end = `(?= in | for | between | from | since | during | last | this | ${month}| \\d|[,.]|$)`;

/** The words that are read, and the patterns that they stand for. "$1" is the first group. */
const lines: readonly (readonly [to: string, ...from: string[]])[] = [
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
    'domestic $1 as a share of $1 supply',
    `(?:share|percentage|proportion|percent) of (?:the )?${fuel}(?: supply)? (?:that )?(?:is |was |comes? |came |coming |supplied )*(?:from|by) (?:the )?${local} (?:refineries|plants|production)`,
  ],

  // The price of a barrel
  [
    'what was the oil price',
    '(?:what|how much) (?:was|is|did|does) (?:a|one|the|our|1) barrel(?: of (?:nigerian |our )?(?:crude oil|crude|oil|bonny light))? (?:selling|going|trading|sell|sold|costing|cost|go|fetch|fetching)(?: for| at)?',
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
    `(?:did|has|have) ${nation} (?:ever |already |finally |really |don )?(?:hit|reach|reached|cross|crossed|touch|touched|pass|passed|made?|get to|got to) (\\d\\S*(?: million| thousand)? barrels(?: of oil)?(?: a day| per day| daily)?)(?= in | for |[,.]|$)`,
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
