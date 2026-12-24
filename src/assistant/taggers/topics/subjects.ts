// How people ask about the subjects in data/topics/, next to the names that the data has for them.
// An entry belongs to the topic with its id, and has no effect while the data has none.
//
// The patterns look for words in the text that reading.ts makes. A word stands for its forms too:
// "price" is also "prices", "priced" and "pricing". "utili*" is any word that starts like that, and
// "_3 " up to three words of any kind. Brackets group, and the rest is as in a regular expression.
//
// A mark says what a name is the name of. <field>, <terminal>, <plant>, <pipeline>, <refinery>,
// <depot> and <power> are records on the map. <company> and <regulator> are bodies, <area> is a part
// of Nigeria and <country> another country. <mapped> is a licence that a record on the map names,
// and <licence> any other one. <name> is a word that nothing here has as a name. <month> and <year>
// follow a word for time. A record on the map has only its mark. All others keep their words too.

export interface Subject {
  id: string;
  /**
   * The ways to ask. Every part of one, between the "&", has to be in the sentence, in any order.
   * The words that match are the span.
   */
  ways: readonly string[];
  /** With one of these the sentence is about something else, also when it has a name of the topic. */
  not?: string;
  /** Also with the words in `elsewhere`. */
  always?: true;
  /** Only when the sentence is about no other subject. */
  last?: true;
  /** The glossary has an example for one month, and a question about that month belongs to it. */
  exceptMonths?: true;
}

const oil = 'crude|oil|condensate|petroleum';
const goods = `${oil}|gas|lng`;
const motorFuel = 'petrol|pms|fuel|diesel|ago|kerosene|kero|dpk|petroleum product';
const cooking = 'cooking gas|lpg';
const prices = '(pump )?price|cost|expensive|cheap|cheaper|worth';
// "Barels" passes for a word, because "barely" is one.
const produce = 'produce|production|productive|output|pump|yield|barrel|barel';
const changed =
  'fall|fell|drop|rise|rose|increase|decrease|decline|low|lower|high|higher|cut|jump|reach|change|reduce|go|went|down|up|poor|affect';
const howMuch = 'how much|how many|figure|number|volume|statistics|data|<year>';
const aPermit = 'licence|licensed|licensing|permit|approval|certificate';
const mapped = '<field>|<terminal>|<pipeline>|<depot>|<plant>|<power>|<refinery>';
const facility = 'refinery|depot|pipeline|terminal|plant|jetty';
const firm = 'company|operator|producer';
const ownership =
  'own|owner|hold|holder|held|belong|whose|who (get|has|have)|which _2 have|operator of|name of';
const law = 'act|pia|law|section|regulate|regulator|regulation|rule';
const burning =
  'burst|explode|explosion|blast|(on|caught|catch) fire|in flames|ablaze|blow up|blew up';
const cleaning = 'clean|in charge|which body|agency|what is|complete';
/** The parts of a national figure that nobody publishes, such as the rigs of one company. */
const singly =
  '<company>|<area>|<field>|<terminal>|(by|which|each|every) _1 (company|state|field|operator)|who|where|map|list|location|site';

/** Words of the Act, the business routes and this site itself, which have answers of their own. */
export const elsewhere = `${law}|(${aPermit})(?! area| holder)|must|requirement|obligation|deadline|bid|bidder|stake|host|calibration|haulage|lubricant|engine oil|working capital|equipment|csv|excel|website`;
/** What the site says about a place on the map, or explains, instead of what is produced there. */
const facts =
  'who(?! is the| (is )?(produce|pump))|why(?! is there no)|when(?! last)|start|began|begin|can(?! you)|status|commission|build|operate|discover*|price|service|sell|pay|rig|map|block|round|royalty|community';

/** The special subject comes before the general one, which cannot use the same words again. */
export const subjects: readonly Subject[] = [
  // The old names of the electricity company. The site search finds the gas-fired plants with them.
  { id: 'off-topic', ways: ['nepa|phcn'], always: true },
  {
    id: 'emergency',
    ways: [
      `leak|smell|${burning} & my|our|house|kitchen|street|near|road|now|help|what (to|do|can|should)|who (do|to|can)`,
      // "Gas cylinder don burst", "tanker don fall for road": what has happened, and no question.
      `cylinder|tanker|generator|station|gas|pipeline|<pipeline> & (don|want to|just|has|have|is|na) _1 (${burning}|fall|fell|overturn|crash|pour)`,
      'fire|smoke & help|now|quick|please & station|depot|tanker|cylinder|kitchen|house|shop|generator',
      `tanker|truck & accident|crash|overturn|fall _2 road|fell _2 road & fuel|petrol|diesel|road|everywhere|now|help|who _3 (call|tell)`,
      '(bush|gas|tanker|fuel|petrol|big) _1 fire|fire _1 (near|at|for|from|around) & what (to|do|can|should) _1 (i|we|do)|who (do|to|can) _1 (i|we|call|tell)|near _1 (pipeline|<pipeline>|depot|station|tank)',
      `swallow|drank|drink|drunk|inhale|breath* in & ${motorFuel}|gas`,
      '(burnt|injured|wounded|bleeding|unconscious) & (who|what) (to|do|can|should|must) _1 (i|we|do|call|tell)|help|hospital|ambulance',
      `(${oil}|${motorFuel}) _4 (enter*|in|into|inside|on|flow*|pour*|reach|for) _1 (our|my) _1 (river|water|farm|land|creek|stream|well|pond|borehole)`,
      'spill|spillage & who _3 (call|tell|contact)|help|(in|on|into) (our|my) _1 (river|water|farm|land|village|creek|stream|well)',
    ],
    not: `${law}|penalty|must|hour|test|methane|${aPermit}|how many|how much|insur*|statistics|safety|service|extinguisher|(?<!oil )(?<!the )company|drill|explore|compensat*|claim|pay|paid|liable|responsible`,
    always: true,
  },
  // "No gas in my area", "fuel queue everywhere": where it is on sale, and not how much there is.
  {
    id: 'local-supply',
    ways: [
      `(no|not|never|without|lack of) _2 (${motorFuel}|gas|lpg)|(${motorFuel}|gas|lpg) _2 (no|not|never|finish|scarce|scarcity|unavailable|hard to (get|find|buy)) & (my|our|this) _1 (area|street|town|village|city|house|estate|community|side|place|state|depot|station)|here|everywhere|<area>|(the|which|that) _1 (depot|station)`,
      `queue|queueing|queuing & ${motorFuel}|station|everywhere`,
      `scarce|scarcity & ${motorFuel}|gas|lpg & here|area|town|city|village|<area>|why`,
    ],
    not: `how (many|much)|suppl*|deliver|import|export|plant|refinery|field|${aPermit}|${law}|pipeline`,
  },
  // Nothing but a price is cheap, whatever else is said about the product.
  {
    id: 'fuel-prices',
    ways: [`${motorFuel}|gas|lpg|cng & cheap|cheaper|cheapest|expensive|costly|costlier|dearer`],
    not: `start|business|shop|route|fee|${aPermit}|build|convert|kit|station|plant|transport|truck`,
  },
  {
    id: 'other-crude-prices',
    ways: [
      '<field>|<terminal>|qua iboe & price|per barrel|(sell|sold) (for|at)',
      `(${oil}) price|price of _3 (${oil}) & today|live|right now|spot|daily`,
    ],
  },
  {
    id: 'crude-export-permit',
    ways: [
      `export|exporter|lift & ${oil} & ${aPermit}|how _1 (to|i|we|my)|i _1 need|requirement|apply`,
    ],
    not: `terminal|<terminal>|how much (crude|oil)|${law}`,
    always: true,
  },
  {
    id: 'exports',
    ways: [
      `(nigerian?|our|bonny light) (${goods}) & (who|which (country|company)) _1 (buy|import)|buyer|<country> _2 (buy|import)`,
      `export & ${goods}|barrel|cargo|mb d|kb d|bpd|mbpd|kbpd`,
      `abroad|overseas|(left|leave|out of) (the country|nigeria)|to _3 <country>|other country & ${goods} & sell|sold|ship|went|go|left|send`,
      `cargo|ship out|(oil|crude) lifting & ${goods}|lift|left`,
      `where _4 (${goods}) (go|sold|ship)|where _2 sell _1 (${goods})`,
    ],
    not: 'cheap*|expensive|export (the|this|that|all|my|it|as|your|a|table|chart)|terminal|pipeline|<terminal>|schedule|import (?!our|nigerian)',
  },
  {
    id: 'jobs',
    ways: [
      'job|vacancy|employment & apply|application|vacancy',
      '(any|there|get|need|want|wan) _1 job|(need|want|wan|find|get|looking for|(can|do) i|i fit) _3 work & oil company|<company>|<regulator>|offshore|rig|refinery',
    ],
    not: 'job of|local content|nigerian|how many|first|repair',
  },
  {
    id: 'other-business-routes',
    ways: [
      `bunkering|tank farm|jetty|petrochemical|bitumen|(jet|aviation) fuel|(crude|oil) (trader|trade|marketer)|(import|importer|importation) (of )?(${motorFuel})|(${motorFuel}|petroleum) (import|importation|importer) & how _1 (to|i|we)|(i|we|you) (want|wan|need|plan)|requirement|business|become|cost|start|step|(${aPermit}) (to|for)`,
      `(start|open|build|set up|own|run|construct|buy) _4 (refinery|depot|pipeline|(power|lng|processing) plant|crude terminal|(drilling|exploration|oil) company)`,
      `(${aPermit}) _6 (modular|mini|new|my|need) _3 (refinery|depot|pipeline)`,
    ],
    not: `who|legal|theft|haulage|supply oil|${law}|${mapped}|${cooking}`,
    always: true,
  },
  {
    id: 'suppliers',
    ways: [
      `who _3 (supply|sell|fabricate|install)|(company|depot|shop) _2 (make|sell|supply)|supplier|contractor|(where|who) (can|do|to|i|fit|we) _3 (buy|get|find|order)|place to (buy|get)|contact (of|for)|recommend & ${motorFuel}|${cooking}|gas|cng|cylinder|tank|skid|dispenser|truck|filling station`,
    ],
    not: `register|difference|complain|(for|as) _1 (supplier|contractor|vendor)|become|${mapped}|refinery|loan|money|quote|amount|app`,
  },
  {
    id: 'profitability',
    ways: [
      'return (on|from)|margin(?! in)|pay back|(make|bring) _2 money|how much (money )?(can|will|do|could|go|fit|is) _5 (make|earn|gain)',
    ],
    not: 'profit (oil|gas|split|share)|nigeria|tax|royalty|<company>|barrel',
    always: true,
  },
  {
    id: 'funding',
    ways: [
      '(raise|get|find|need|give) _1 (capital|money|fund|finance)|grant (for|to start|or)|(invest in|finance|fund|sponsor) my|bank _2 (give|help|finance)',
    ],
    not: 'commission|(committed|minimum) fund|how much (capital|money)|(foreign investor|investor in)',
  },
  {
    id: 'market-advice',
    ways: [
      'buy|invest|put _1 money|put it & should (i|we)|good|best|advise|wise|right|better|which & share|stock|oil|block|field|<company>',
      '(<company>|company|oil|energy) (share|stock)(?! of| in \\S+ <month>)|share (of|in) _1 <company>|good time to (buy|sell|invest)',
    ],
    not: `do you (give|offer|provide)|be sold|site|profit|hold|government|market share|<company> share (of|in)(?! \\d)|${cooking}|${motorFuel}`,
  },
  {
    id: 'permit-timelines',
    ways: [
      `(how|too) long|how many (working )?(day|week|month)|how (soon|quick*|fast)|slow|time to get|how much longer|pending|when _4 (come out|ready|approve)|delay & ${aPermit}|approve|registration|register`,
    ],
    not: `last|valid|expire|decide|(have|has|had) to|must|deadline|renew|hold|until|till|notice|registration close|${law}`,
    always: true,
  },
  {
    id: 'people',
    ways: [
      'president|minister( of (state|petroleum))?|chairman|dg|boss|head & who|name|current|new',
      'who _2 (lead|in charge|oga)|boss|head & <regulator>|<company>',
      'who is _1 <name>',
    ],
    not: 'appoint|duty|approve|remove|site|give|act|law|sign',
    always: true,
  },
  // "Who runs the Bonny terminal, is it still Shell" asks for the operator, which the map has.
  {
    id: 'people',
    ways: ['who _2 (run|manage) & <regulator>|<company>'],
    not: 'appoint|duty|approve|remove|site|give|act|law|sign|terminal|refinery|plant|pipeline|depot|field|project',
    always: true,
  },
  { id: 'rig-detail', ways: ['(cold|warm|hot|smart) _1 stack* & rig|how many|<year>'] },
  {
    id: 'rig-detail',
    ways: [`rig & name|own|owner|${singly}|offshore|onshore`],
    not: 'stack|service',
  },
  {
    id: 'oil-history',
    ways: [
      `(who|when|which|what|where (was|did)) _4 (discover|discovered|found|strike) & ${oil} & first|discovered|nigeria|where`,
      `(who|president) _3 (sign|signed|write|wrote) & ${law}`,
    ],
    not: 'report|state|holder|theft|<field>|<area>',
    always: true,
  },
  { id: 'lost-documents', ways: [], always: true },
  {
    id: 'forecasts',
    ways: [
      '(who|which _1 company) (will|go) win & <licence>|block|round|bid',
      '(when|will) _1 (nigeria|we|the country|the government) _1 (stop|end|become|be able)',
    ],
    always: true,
  },
  {
    id: 'licence-holders',
    ways: [
      `<licence> & who|${ownership}|operate|operator`,
      `(oml|opl|pml|ppl)(?! \\d)|oil block|licence|marginal field|lease|block & ${ownership}|list of|which _1 company _1 (get|got|own|hold|operate)`,
    ],
    not: `fee|hold \\d+|bid|bidder|round|seismic|last|how long|can|may|do i|minister|expire|import|filling|must|${law}|transfer|pay|when|why|difference|won|haulage|${mapped}|<mapped>`,
    always: true,
  },
  {
    id: 'spill-detail',
    ways: [
      `spill|spillage & ${singly}|<name>|report|community|village|river|creek|compensation|(last|latest|biggest|worst) _1 spill`,
    ],
    not: `${cleaning}|do _1 spill`,
  },
  {
    id: 'oil-spills',
    ways: [`spill|spillage & ${howMuch}|cause|pollut*`],
    not: cleaning,
  },
  {
    id: 'flaring-detail',
    ways: [`flare|(burn|burnt) _2 gas|gas (burn|burnt) & ${singly}|<plant>`],
    not: 'penalty|allow|monitor|why|stop|report|pay|fine|commerciali*',
  },
  {
    id: 'other-countries',
    ways: [
      `<country>|world*|global*|opec _1 (production|output|member|country)|(angola|libya|algeria|ghana|egyptia|russia|venezuela|america|gabone)\\S+|which country|(top|producing|african) _3 country|other country & ${produce}|producer|price|reserve|${goods}|petrol|refinery|biggest|compare`,
    ],
    not: `${mapped}|pipeline|company|body|us (dollar|barrel|gallon)|import|buy|export|come from|world bank`,
  },
  {
    id: 'fuel-prices',
    ways: [
      `${motorFuel}|gas|lpg|cng & ${prices}|(sell|sold|go|going) (for|at)(?! _1 <month>)|is sell|(how much|\\d+) naira|how much(?= (now |today )?$)|how much (is|be|are|was|na|for|to (buy|fill|refill))(?! your)|pay _1 for`,
      `cylinder|\\d+(\\.\\d+)? kg|refill & ${prices}|how much`,
    ],
    not: '(left|remain|remaining|is|be) (in|inside|for) (my|the|a|our) cylinder|control|set|fix|publish|fee|levy|tax|penalty|fine|sector|start|business|shop|transport|truck|storage|deregulat*|subsid*|market pricing|domestic (base|gas)|produc*|output|gas sale|demand|supply|flare|(?<!(at|for|from|in|every|all|any|which|nnpc) _2 )(filling|petrol|gas|fuel|cng|lpg) (station|plant|tank|distribution|retail|outlet)|product retail|differ|test|convert',
  },
  {
    id: 'demand',
    ways: [
      `(size|value|worth) _3 market|market (size|value|worth)|how (big|large) _4 market & ${motorFuel}|${goods}|lpg|cng|energy`,
      `demand|shortage|shortfall|scarcity|enough|(nigerian?|country|we|people) (need|require|use|consume)|consumption & ${motorFuel}|gas|lpg|cng|energy|electricity`,
    ],
    not: 'test|start|business|customer|company|buy from|(need|require) to',
  },
  {
    id: 'imports',
    ways: [
      `import|importer & ${motorFuel}|lpg & who|where|(by|which) _1 (company|marketer|port|country)`,
      `import|importer|brought in|bring|discharge & ${motorFuel}|gas|lpg|cng|product|<refinery>|<company>`,
      `(${motorFuel}|${cooking}) (_2 come from|from (abroad|<country>))|buy (${motorFuel}) from`,
    ],
    not: 'duty|how (do|can|to) i|<terminal>|export|legal|allow|ban|cheaper|money',
  },
  {
    id: 'oil-theft',
    ways: [
      `theft|stolen|steal|thief|thieve|illegal (oil )?(bunkering|refining|tapping)|(crude|oil) loss|(illegal|artisanal) refinery & ${oil}|barrel|barel|bunkering|${howMuch}`,
      '(lost|loss|lose|losing) _5 (theft|bunkering|vandal*|thieve)',
    ],
    not: 'because|legal|punish*|penalty|who|why|affect|deferred|responsible|cause',
  },
  {
    id: 'revenue',
    ways: [
      '(oil|government|gas) income|money _1 from (oil|gas|crude)',
      `royalty|penalty|tax|bonus|fine & collect|receive|paid|did _8 pay|earn & ${howMuch}|total`,
      `how much|what & government|nigeria|country|federal|we & (get|got|make|made|earn|receive|reali[sz]*) _3 (from|in)|money & ${goods}`,
      `contribute|contribution|share & gdp|budget|economy & ${goods}`,
      'how much & nigeria|country|government|nnpc & spend|spent|pay (?!to)',
    ],
    not: `who|should|suppose|due|when|revenue service|rate|estimate|return|<regulator> do|${produce}|community`,
  },
  {
    id: 'opec-quota',
    ways: ['(opec )?quota & <month>|<year>|year|month|time|met|meet|comply|exceed'],
    // The example of the glossary is for the latest month.
    not: 'who|set|include|what _2 current _1 quota|what _3 quota _2 now',
    exceptMonths: true,
  },
  {
    id: 'reserves',
    ways: [
      `reserve|[123]p & ${goods}|proven|proved|<field>|nigeria|our|size|<area>|[123]p`,
      `how (much|many) _1 (${goods})|how many (year|barrel) & (nigeria|we|country) _1 (has|have|get)(?! to)|left|remain|ground|under _1 sea & ${goods}|barrel`,
      'when|will|how long & oil|gas|crude & finish|run out|dry up',
      '(has|have|hold|with) _3 (tcf|trillion|billion barrel)',
    ],
    not: 'strategic|emergency|petrol|fuel|cylinder|information|submit|report|difference|contingent|day',
  },
  {
    id: 'refinery-output',
    ways: [
      `<refinery>(?! <company>)|refinery & ${produce}|utili*|percent of capacity|litre|turn out|refine|running at|full capacity|capacity (is )?(being )?used|how much _4 make|volume|came out`,
      `(${motorFuel}|aviation fuel) _1 (from|by|out of) _1 (<refinery>|<company>) & <month>|<year>|how much`,
    ],
    not: `(?<!(percent of|full) )capacity(?! (is )?(being )?(used|utilisation))|where|(up|down|mid)stream|import|receive|deliver|${facts}`,
  },
  {
    id: 'asset-activity',
    ways: [
      `${mapped}|the _2 (${facility})|at <name> & busy|how full|how many ship|queue|congest*|truck|load|loading|vessel|corro*|leak|rust*|condition|pressure|flow|electricity|generate|carry|(pass|went) (through|inside)|process|export|left in`,
      'truck|vessel|ship|tanker & load|queue|discharge|waiting',
      'how many (mw|megawatt) _4 (generate|produce)',
    ],
    not: `capacity|where|which|what (type|kind|does)|state|still|${facts}`,
  },
  {
    id: 'field-production',
    ways: [
      `<field>|<\\w+> _1 field & ${produce}|how much (${goods})`,
      `(each|per|by|which|every|single|top|best|most|our|biggest|largest|the|all|marginal|list) _3 field & ${produce}`,
    ],
    not: `(?<!of )(our|my) _1 field (make|produce|pump)|still|(?<!how (much|many) _1 )(is|are) _4 \\S+ producing|field _2 producing(?! _1 (most|more))|capacity|operator|where|reserve|company|${facts}`,
  },
  {
    id: 'operator-production',
    ways: [
      `<company>|(which|each|every|per|top|biggest|largest) _3 (${firm})|who (is )?(produce|pump)|producer|operator|private sector|independent|psc|production sharing & ${produce}|(oil|gas|crude) from`,
      '(biggest|largest|top|main|leading|rank) _2 producer',
    ],
    not: `<company> _2 (figure|say|said|report|publish|number|data)|(?<!marginal )field|<refinery>(?! <company>)|<power>|<plant>|<terminal>|${facility}|supply|contract|${motorFuel}|${facts}`,
  },
  {
    id: 'state-production',
    ways: [
      `where (is|are) _1 (oil|crude) _1 (found|produced|located) & oil|crude`,
      `<area>|(which|what|each|every|per|by|top|biggest|nine|all) _2 (state|zone|region|part)|(rank )?the state|state with|producing state|offshore|onshore|deepwater & ${produce}|crude|come from|give _1 (most|more)|how much (oil|gas)|(get|has|have) _1 (oil|gas)`,
    ],
    not: `field|${facility}|${mapped}|station|theft|stolen|affect|${facts}`,
  },
  {
    id: 'forecasts',
    ways: [
      `predict|projection|projected (to|${goods}|${produce})|target|future|next (month|year|quarter)|expect|will|going to|(reach|hit) _8 by _2 <year> & ${produce}|sale|${goods}|rig`,
    ],
    not: `round|due|ready|take|commission|${mapped}|${facility}|<regulator>|start|royalty|i will|come out|export|show|update|publish|data|who`,
    last: true,
  },
  {
    id: 'causes',
    ways: [
      `why|reason|attack|vandalism|sabotage|cause|how come|what (made|make|drove|drive)|responsible|behind|affect|impact|because|due to|explain|effect|strike & ${changed}|impact & ${produce}|sale|${goods}`,
      'what happened to _3 (production|output|sale)',
    ],
    not: `annual report|table|site|page|blank|differ*|match|your?|count|exclud*|includ*|revis*|missing|publish|provisional|price|cost|assessment|environmental|${mapped}`,
    last: true,
  },
  {
    id: 'unmapped-asset',
    ways: [
      `<name> (?!(for|in|of|on|by|from) )_2 (${facility}|station|field|lng|tank farm)|<area> lng`,
      '(filling|petrol|fuel|service|gas) station|cooking gas plant|gas (shop|seller)|refill _1 gas & near*|closest|around (me|here)|show|where|find|(in|at|around) _2 (<name>|<area>)',
    ],
    not: 'every|all|how (near|close|far)|open an?|build|start|business|fee|requirement|your|<plant>',
    last: true,
  },
];
