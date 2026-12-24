// What people ask when something has happened to them, or when they want to do a thing in a certain
// way: a missed date, a fire, stolen data, a sale of a licence. See table.ts.
import { length, money, permit, station } from './patterns.ts';
import { rule, type Rows } from '../rows.ts';

const whom = 'who|whom|where|report|tell|notify|inform|call|contact|do|must|have to|need to';
const flaring =
  'flar\\w*|burn(s|ing|t|ed)? (off )?(the |their |our )?gas|gas (that |which )?((it|they|we|he) )?(is |are )?burn(s|t|ed|ing)?( off| away)?';
const fine = 'fines?|penalt\\w*|charge[sd]?|punish\\w*|pays?';
/** Who gets the money, how much came in, and when no fine is due. */
const notTheRate =
  'tax\\w*|deduct\\w*|who|where|goes|go|used|fund|federation|communit\\w*|total|collected|revenue|avoid|exempt\\w*|vent\\w*|emergenc\\w*|when|why|which|act|happens?|did|paid|20\\d\\d';
const aroundFlaring =
  'thousand|cubic|feet|foot|mscf|scf|standard|gas|flared|oil|company|companies|operators?|producers?|fields?|nigeria|every|for|at|it|they|that|off|away|in|by|of|a|the|does|do|is|are|pay|pays';
/** What people say around the thing they ask about. */
const story =
  '(my|our|the|an?|some|his|her) (father|mother|brother|sister|uncle|son|daughter|husband|wife|friend|boss|company|firm|partner|team|town|village|street|area)|(this|yesterday|last|in the) (morning|afternoon|evening|night|week)|yesterday|today|tomorrow|just now|there (was|is|has been)|we (had|have|want|are)|i (had|have|want|am)|is that (normal|right|legal|correct|allowed)|what happens|nobody|somebody|someone|(already|still|even)';

export const duties: Rows = [
  [
    'guide/licensing-round-timetable',
    rule(
      /* says */ ['NUPRC must also have received the fees'],
      /* ask */ [
        'fees?|payment|money|transfer',
        'arriv(e|es|ed)|reach(es|ed)?|land(s|ed)?|clear(s|ed)?|receiv(e|es|ed)|get there|come in|late|after|not yet',
        'licensing round|bid round|registration|bid|nuprc',
      ],
      /* not */ `how much|permit|refund\\w*|guarantee|bonus|data|service`,
      /* also */ `${story}|bank|says?|will|only|form|goes in|on (mon|tues|wednes|thurs|fri)day|fine|valid|application|deadline|closing|the day`,
      /* title */ 'The fees and the proof of payment have to be there by the closing day too',
    ),
    rule(
      /* says */ [
        'later applications are rejected whatever the reason',
        'Applications must reach NUPRC by',
      ],
      /* ask */ [
        'miss(ed|ing)?|late|after (the )?(deadline|closing|registration)|delay(ed)?|too late',
        'bid round|licensing round|round|registration|oil blocks?|bidding',
        'still|accept(ed)?|take|will|can|may|what (happens|if)|apply|allow(ed)?|chance',
      ],
      /* not */ 'fees?|guarantee|bonus|2025|permit|when',
      /* also */ `${story}|closing|dates?|deadline|because|bank|slow|network|portal|application|take`,
      /* title */ 'Applications that come after the closing time are rejected',
    ),
  ],
  [
    'guide/licensing-round-eligibility',
    rule(
      /* says */ ['For categories B to D, a new company', 'This way is not open for category A'],
      /* ask */ [
        '(no|without|never|new|lacks?|little) (\\w+ ){0,3}?(experience|track record|drilled|compan(y|ies)|produced)|(compan(y|ies)|we) (is|are|has|have) (new|never|no)',
        'qualif(y|ied|ies)|prequalif\\w*|bid|apply|take part|round|blocks?',
        'managers?|management|team|staff|directors?|experience|new|track record',
      ],
      /* not */ `${money}|fund\\w*|how many|still|when|deadline|too late`,
      /* also */ `${story}|drilled|wells?|but|years?|\\w+ years|in|exploration|production|shallow water|onshore|frontier`,
      /* title */ 'Outside the deep offshore, the experience of the management team can count',
    ),
    rule(
      /* says */ [
        'NUPRC’s documents do not agree on the committed funding',
        'say at least US$200 million for category A',
        'The prequalification criteria on the portal',
        'Plan for the higher amount',
      ],
      /* ask */ [
        'fund(s|ing)?|money|capital|finance|cash|financial(ly)?',
        'show|prove|proof|need|require\\w*|have|minimum|qualif\\w*|committed|least',
        'onshore|shallow( water)?|deep( offshore| water)?|frontier|offshore',
        'blocks?|round|qualif\\w*|bid|category|licen[cs]e|apply',
      ],
      /* not */ 'fees?|bonus|guarantee|rent|two|several|royalt\\w*|host|decommission\\w*|2025',
      /* also */ 'how much|must|we|for an?|each|per|one|to',
      /* title */ 'NUPRC’s own documents do not agree on the amount for every category',
    ),
  ],
  [
    'guide/pia-assignment',
    rule(
      /* says */ ['If the Minister has not replied within', 'The Commission has 60 days'],
      /* ask */ [
        length,
        'minister|commission|nuprc|consent|approv\\w*|permission|decide|answer|reply',
        'transfer(ring|red)?|assign(ing|ment|ed)?|sale|sell(ing)?|change of control',
        'licen[cs]es?|leases?|blocks?|stake|share|interest|ppl|pml',
      ],
      /* not */ `${station}|depot|permit|lpg|bid|nmdpra`,
      /* also */ `${story}|does|have|take|get|for|to|of|prospecting|mining|oil`,
    ),
    rule(
      /* says */ [
        'The buyer must be a company incorporated in Nigeria',
        'A holder cannot assign or transfer',
        'The Minister gives it on the recommendation',
      ],
      /* ask */ [
        'buy(ing|s|er|ers)?|acquire|purchase|take over',
        'prospecting licen[cs]es?|mining leases?|ppls?|pmls?|oil (block|licen[cs]e|lease)s?|(stake|share|interest|part) (in|of) (an?|our|the|my) (oil )?(block|field|licen[cs]e|lease)',
        'who|can|may|could|foreign\\w*|abroad|allowed|need|must',
      ],
      /* not */ `how (much|many|long)|fees?|bid|round|${station}|depot|sell|car|house`,
      /* also */ `${story}|existing|another|compan(y|ies)|firms?|investors?|from|holder`,
    ),
    rule(
      /* says */ [
        'A holder cannot assign or transfer a prospecting licence',
        'The Minister gives it on the recommendation',
        'The Commission has 60 days',
      ],
      /* ask */ [
        'sell(ing)?|sold|transfer(ring|red)?|assign(ing|ed)?|farm(ing)? (out|down)|giv(e|ing) up',
        'prospecting licen[cs]es?|mining leases?|ppls?|pmls?|oil (block|licen[cs]e|lease)s?|(stake|share|interest|part) (in|of) (an?|our|the|my) (oil )?(block|field|licen[cs]e|lease)',
        'who|whose|consent|approv\\w*|permission|allowed|may|can|need|how|agree\\w*',
      ],
      /* not */ `how (much|many|long|soon)|fees?|bid|round|${station}|depot|most|2025|car|house`,
      /* also */ `${story}|\\d+ percent|percent|another|other|compan(y|ies)|part|share|stake`,
      /* title */ 'The Minister has to consent in writing first',
    ),
  ],
  [
    'guide/pia-host-community-money',
    rule(
      /* says */ ['If vandalism, sabotage or civil unrest', 'This does not apply when the cause'],
      /* ask */ [
        'broke|br(eak|oken)|burst(s|ed)?|cut|blew up|bomb(ed)?|vandal\\w*|sabotag\\w*|destroy\\w*|damag\\w*|stole|unrest',
        'pipelines?|flow ?lines?|wells?|well ?heads?|facilit(y|ies)|line|equipment',
        'communit(y|ies)|villages?|towns?|trust|area',
        'pays?|money|hold back|keep|repairs?|lose|cost|deduct\\w*|remove|take',
      ],
      /* not */ 'report|jail|prison|penalt\\w+',
      /* also */ `${story}|boys|youths?|people|because|for|company|go|back`,
      /* title */ 'The repair cost is taken from what the community would receive',
    ),
    rule(
      /* says */ ['The yearly contribution is'],
      /* ask */ [
        'communit(y|ies)|villages?|host',
        'every year|each year|yearly|annual(ly)?|per year',
        'give|pay|contribut\\w*|share|money|owe|get|receive|percent',
      ],
      /* not */ 'project|scholarship|jobs?|deadline|when|late',
      /* also */ `${story}|oil|compan(y|ies)|law|say|says|suppose(d)?|dem|them|must|since|here`,
    ),
  ],
  [
    'route/filling-station',
    rule(
      /* says */ [
        'Required for staff of filling stations',
        'Generally two years for each certificate',
        'Failing to train staff',
      ],
      /* ask */ [
        'attendants?|staff|workers?|employees|pump (boys?|girls?)|fuel sellers?',
        'safety|mistdo|train(ing|ed)?|certificates?|course',
        `need|must|required?|have to|should|necessary|law`,
      ],
      /* not */ `how (much|long|often|many)|${money}|drivers?|trucks?|depot|lpg|cng|gas|offshore|upstream|years? old`,
      /* also */ undefined,
      /* title */ 'Station staff need the MISTDO safety training',
      /* yes */ 'Yes',
    ),
    rule(
      /* says */ ['Nobody under 18 may work'],
      /* ask */ [
        '1[0-7]|under 18|minors?|child(ren)?|teenagers?|underage',
        `forecourt|${station}|pumps?`,
        'work(s|ing)?|help(s|ing)?( out)?|sell(s|ing)?|serve|job|employ|hire',
      ],
      /* not */ '\\d+ (litres|tonnes|days|workers|staff|pumps)',
      /* also */ `${story}|who|is|years? old|aged?|during|holidays?|school|weekends?|out|petrol|fuel`,
      /* title */ 'Nobody under the age limit may work in a dangerous area',
      /* yes */ 'No',
    ),
    rule(
      /* says */ ['NMDPRA also penalises short measure'],
      /* ask */ [
        'meters?|pumps?|measure|litres?',
        'adjust\\w*|tamper\\w*|short|cheat\\w*|less|not (reach|complete|full)|rigged|wrong|false|fake',
        `${station}|petrol|fuel|diesel|pumps?`,
      ],
      /* not */ `calibrat\\w*|supply|billion|million|stock|average|a day|fines?|penalt\\w*`,
      /* also */ `${story}|\\d+ litres?|reach|who|report|them|their|to|one|go`,
    ),
  ],
  [
    'guide/pia-gas-flaring',
    rule(
      /* says */ [
        'Midstream facilities, such as gas processing plants',
        'Its 2025 regulations allow venting',
        'Flaring without one carries',
      ],
      /* ask */ [flaring, fine, 'plants?|midstream|permit|nmdpra'],
      /* not */ `${notTheRate}|upstream|nuprc`,
      /* also */ `${aroundFlaring}|without|at|for|gas plant|processing`,
      /* title */ 'For gas plants and other midstream work the regulations set a rate for each volume',
    ),
    rule(
      /* says */ [
        'The amount of the fine is left to regulations',
        'The copy of the 2023 flaring regulations',
      ],
      /* ask */ [flaring, fine, 'how much|what|amounts?|rates?|per|each|cost'],
      /* not */ `${notTheRate}|plants?|midstream|permit|nmdpra`,
      /* also */ aroundFlaring,
      /* title */ 'No rate is given here for oil and gas fields. The guide has the one for gas plants and other midstream work',
    ),
  ],
  [
    'route/lpg-refilling-plant',
    rule(
      /* says */ ['Report a death, serious injury, fire'],
      /* ask */ [
        'fire|explosion|explod\\w*|accident|injur\\w*|death|died|killed|burnt|blast|gas (leak|release)|leak(ed|age)?',
        whom,
        '(gas|lpg|refilling|filling) plant|plant|gas shop|lpg|cooking gas',
      ],
      /* not */ 'pipelines?|crude|well|oil spill|data|fire (certificate|service|clearance|extinguisher|permit|training|safety|equipment)|training|how much|prevent|flar\\w*|gas plant in|insurance',
      /* also */ `${story}|when|how (soon|fast|long|quickly)|by|at|within|hours?|days?`,
    ),
  ],
  [
    'route/gas-logistics-software',
    rule(
      /* says */ ['The controller has 72 hours', 'On learning of a breach'],
      /* ask */ [
        'stole|stolen|theft|breach(es|ed)?|leak(s|ed)?|hack(ed|ers?)?|lost|exposed',
        'data|customers?|clients?|personal|records?|list|accounts?|phone numbers',
        `${whom}|${length}|fast|hours?`,
      ],
      /* not */ 'cylinders?|fuel|petrol|gas leak|pipeline|spill|crude',
      /* also */ `${story}|has|list|laptop|database|it|to`,
      /* title */ 'The company that decides how the data is used tells the Nigeria Data Protection Commission',
    ),
    rule(
      /* says */ ['Gas trading, storage or carriage needs other licences'],
      /* ask */ [
        'software|app|apps|platform|website|start-?up|technology',
        'licen[cs]es?|permits?|approval',
        'trad(e|es|ing)|carr(y|ying|iage)|transport\\w*|distribut\\w*|stor(e|ing|age)|sell(s|ing)?',
        'gas|lpg|fuel',
      ],
      /* not */ `${money}|${length}|valid|nmdpra|service permit`,
      /* also */ `${story}|only|just|also|if|for|to|do`,
      /* title */ 'Software alone needs none of these, but trading, storing or carrying gas does',
    ),
  ],
  [
    'route/lubricants-distribution',
    rule(
      /* says */ [
        'The schedule prices four distributor classes',
        'It does not say what separates them',
      ],
      /* ask */ [
        'class(es)?|e [dr] ?\\d|categor(y|ies)',
        'differences?|differs?|separates?|mean(s|ing)?|decides?|which',
        'lub\\w+|engine oil|e [dr] ?\\d',
      ],
      /* not */ 'how much|cost|fees?|price|import\\w*|cheap\\w*|penalt\\w*',
      /* also */ `${story}|between|and|what|licen[cs]es?|for|the|my|do|i|need|retail\\w*|distribut\\w*|\\d`,
      /* title */ 'The fee schedule does not say what separates the classes',
    ),
    rule(
      /* says */ [
        'The fee schedule has an import licence for synthetic',
        'It costs US$1,000',
        'Importing without a licence carries',
        'Goods that SON regulates also need a product certificate',
      ],
      /* ask */ [
        'import(s|ed|ing)?|bring(ing)? in|ship(ped|ping)?( in)?|from (abroad|overseas|china|dubai|india|europe|outside)',
        'lub\\w+|engine oil|motor oil|base oil|grease',
        'licen[cs]es?|permits?|need|required?|before|ready|approvals?|must|papers|documents|certificates?|how',
      ],
      /* not */ `how much|${length}|data|figures?|statistics|penalt\\w*|fines?|punish\\w*|without`,
      /* also */ `${story}|to|goods|are|what|dubai|china|from|be|the`,
      /* title */ 'Importing lubricants needs an import licence of NMDPRA',
    ),
  ],
  [
    'term/nigerian-content-development-fund',
    rule(
      /* says */ ['The company that awards an upstream contract', 'NCDMB manages the fund'],
      /* ask */ [
        'ncdf|ncdmb|nigerian content|content fund|1 percent|one percent',
        'deduct\\w*|t(ake|akes|ook|aken)|remov\\w*|with ?h(eld|old)|cut|off|less|minus|missing|subtract\\w*',
        'invoice|contract|payment|client|company|us|our|bill',
      ],
      /* not */ 'late|penalt\\w*|refund\\w*|certificate|when',
      /* also */ `${story}|oil|wrote|beside|it|from|why|percent|1`,
      /* title */ 'That is the levy for the Nigerian Content Development Fund',
    ),
  ],
  [
    'event/data-protection-audit-return',
    rule(
      /* says */ ['A late return costs half as much again', 'The filing fee is'],
      /* ask */ [
        'late|miss(ed)?|overdue|after|not (filed|file)|forgot|was due|deadline has passed',
        '(data (protection )?|ndpc )?(audit )?returns?',
        'data protection|ndpc|audit',
      ],
      /* not */ 'first|tax|nuprc|nmdpra',
      /* also */ `${story}|due|filed?|it|cost(s)?|how much|us|to be|penalt(y|ies)|fined?|pay|and`,
    ),
  ],
  [
    'term/dpr',
    rule(
      /* says */ [
        'Its assets, rights and obligations passed to',
        'Licences and permits it issued stayed valid',
      ],
      /* ask */ [
        'dpr|department of petroleum resources',
        'still|exists?|old|replaced?|now|valid|happened|today|became|become|called|gone|scrapped|instead|took over|takes over',
      ],
      /* not */ money,
      /* also */ `${story}|licen[cs]es?|permits?|has|have|issued|by|it|says?|said|told|should|go|get|apply|there|for|${station}|depot|or|nmdpra|nuprc`,
      /* title */ 'DPR no longer exists: NUPRC and NMDPRA took over from it',
    ),
  ],
  [
    'guide/pia-fuel-supply-and-retail',
    rule(
      /* says */ ['of each bulk sale of petroleum products, the supplier must give'],
      /* ask */ [
        'bulk|wholesale|cargo',
        'sales?|sold|sell(ing)?',
        'report(ed)?|tell|details|notify|inform|submit|file',
        `${length}|by|day|days|deadline|must|have to`,
      ],
      /* not */ `${money}|crude|gas|when|due|sales report`,
      /* also */ `${story}|\\d+|january|february|march|april|may|june|july|august|september|october|november|december|petrol|diesel|of|on|have|the`,
    ),
  ],
  [
    'term/lpg-lng',
    rule(
      /* says */ ['LPG is liquefied petroleum gas', 'LNG is liquefied natural gas'],
      /* ask */ ['lpg', 'lng', 'cooking|kitchen|cylinders?|home|house|cook'],
      /* not */ `${money}|export\\w*|suppl\\w*|import\\w*|production|plants?|train`,
      /* also */ 'my|difference|between|them|which|same|or|use',
      /* title */ 'Cooking gas in a cylinder is LPG',
    ),
  ],
  [
    'term/strategic-stock',
    rule(
      /* says */ [
        'The national strategic stock is a reserve',
        'It is separate from operating stock',
      ],
      /* ask */ [
        'strategic|emergency (stock|reserve)',
        'sufficiency|sufficient|days of (stock|supply|cover)|stock days|operating stock|fuel in (store|depots)',
        'same|difference|different|versus|vs|or|and|confus\\w*',
      ],
      /* not */ undefined,
      /* also */ '\\d+( ?-? ?days?)?|days?|stocks?|fuel|thing|reports?|that|nmdpra|national|reserves?',
      /* title */ 'The strategic stock is a reserve for emergencies, and stock sufficiency counts all fuel in store',
      /* yes */ 'No',
    ),
  ],
  [
    'term/midstream',
    rule(
      /* says */ [
        'Midstream is the processing',
        'The Petroleum Industry Act puts refineries',
        'NMDPRA regulates it',
      ],
      /* ask */ [
        '(gas|processing) plants?|gas processing( plants?)?|main pipelines?|gas pipelines?',
        'regulat(or|ors|es|ed)|in charge|oversees?|responsible|supervis\\w*|controls?|under',
        'nuprc|nmdpra|which|who|whose|whom',
      ],
      /* not */ 'how much|fees?|costs?|power|prices?|tariffs?|safety|own(s|er|ed)?|minister|approve\\w*',
      /* also */ `${story}|beside|near|behind|our|village|town|house|there|processing|of|it|or`,
      /* title */ 'Refineries, gas plants and main pipelines are midstream, which NMDPRA regulates',
    ),
  ],
  [
    'route/cng-refuelling',
    rule(
      /* says */ [
        'says cylinders made for other uses must not be adapted',
        'said that a cylinder not made for CNG had exploded',
      ],
      /* ask */ [
        'cylinders?|gas bottles?',
        'cng',
        'cooking|lpg|kitchen|old|ordinary|normal|convert|adapt(ed)?|any',
        'can|may|use|put|fill|allowed|safe|ok',
      ],
      /* not */ `${money}|how (long|many)|requalif\\w*|test(ed)?`,
      /* also */ `${story}|car|in|vehicle|bus|keke|with|it|gas|boot`,
      /* title */ 'A cylinder made for another use must not be adapted for CNG',
      /* yes */ 'No',
    ),
  ],
  [
    'route/inspection-and-calibration',
    rule(
      /* says */ ['The equipment must be owned by the applicant'],
      /* ask */ [
        'rent(s|ed|ing)?|leas(e|es|ed|ing)|borrow(s|ed|ing)?|hir(e|es|ed|ing)|own',
        'equipment|tools?|instruments?|machines?',
        'ncec|equipment certificate|content equipment( certificate)?|ncdmb certificate',
      ],
      /* not */ money,
      /* also */ 'test|nigerian|content|certificate|still|get|and|we',
    ),
  ],
  [
    'route/oilfield-equipment-maintenance',
    rule(
      /* says */ [
        'Leave work on parts that hold pressure',
        'Ask a prime contractor for one approved',
      ],
      /* ask */ [
        '(still |live |is )?(running|live|pressur\\w*|hazardous)( plants?| equipment| vessels?| parts?| areas?)?',
        'repairs?|maintenance|maintain|work|jobs?|crew|service',
        'plants?|equipment|vessels?|parts|machinery',
      ],
      /* not */ `${money}|test|station|lpg|cylinders?|cng|permit|valid`,
      /* also */ `${story}|new|take|on|that|or|crew|can|first|start`,
      /* title */ 'A new company should leave that work to companies that are qualified for it',
    ),
  ],
  [
    'route/upstream-service-company',
    rule(
      /* says */ [
        'A company that serves both sides needs both',
        'Upstream work needs a NUPRC',
        'Midstream and downstream work needs the NMDPRA',
      ],
      /* ask */ [
        `${permit}|permits?`,
        'one|both|two|same|single|enough|each|also',
        'upstream|oil ?fields?|wells?|rigs?|nuprc',
        'downstream|midstream|depots?|stations?|nmdpra|refiner(y|ies)',
      ],
      /* not */ `${money}|${length}|valid|papers|documents|difference|flar\\w*|export|drill\\w*`,
      /* also */ `${story}|workshop|serves?|would|will|for|do|and|fuel|also|work|clients?|customers?|service|use`,
      /* title */ 'Two permits: one from NUPRC for upstream work and one from NMDPRA for the rest',
    ),
    rule(
      /* says */ ['With the service charge, the portal asks', 'The guide prints lower totals'],
      /* ask */ [money, 'general', 'major', 'speciali[sz]ed', 'nuprc|ogisp|upstream'],
      /* not */ 'nmdpra|mdogisp|downstream|midstream',
      /* also */ 'permits?|service|in total|altogether|total|for|all|each',
    ),
  ],
  [
    'term/companies-income-tax',
    rule(
      /* says */ ['The Nigeria Tax Act 2025 sets it at'],
      /* ask */ [
        'compan(y|ies) (income )?tax|corporate tax|cit|income tax',
        'small|turnover|turns over|sales of|makes?|earns?',
        'pay|rate|exempt\\w*|need|have to|how much|owe|percent|is|are|when does',
      ],
      /* not */ 'when|deadline|late|return|personal',
      /* also */ `${story}|(naira )?\\d+( million| billion)?( naira)?|a year|per year|of|we|service|year|turns|over|do`,
      /* title */ 'A small company pays none, and that depends on its turnover and its fixed assets',
    ),
  ],
  [
    'route/lpg-distribution',
    rule(
      /* says */ [
        'Or a partner who holds the right licence stays the seller',
        'Compare the two',
        'Before you sign a lease or take an order',
      ],
      /* ask */ [
        '(licen[cs]ed|existing|another|a) (dealer|seller|partner|company|shop|distributor|supplier)|partner|agent',
        'without|instead|only|just|for me|on (my|our) behalf|commission|customers',
        'gas|lpg|cylinders?',
        'shop|outlet|licen[cs]ed?|sell\\w*|own',
      ],
      /* not */ `${money}|petrol|diesel|cng|penalt\\w*|nmdpra has|contractor|${length}`,
      /* also */ `${story}|bring|while|opening|open|of|do|the|deliver\\w*|my own|customers`,
      /* title */ 'That is the second way in the guide: a licensed partner stays the seller',
    ),
    rule(
      /* says */ ['asks for it to be tested again'],
      /* ask */ [
        'cylinders?|gas bottles?',
        '(19|20)\\d\\d|\\d+ years? old|(made|dated|stamped|year) (in|on)',
        'still|can|may|safe|fill(ed)?|use|valid|good|expired?',
      ],
      /* not */ `cng|${money}|vehicle|car|petrol|diesel`,
      /* also */ `${story}|(19|20)\\d\\d|year|on|my|is|be|it|the|gas|\\d+ years`,
      /* title */ 'Count from the year of make: a steel cylinder has a limited life and is tested again on the way',
    ),
  ],
  [
    'guide/licensing-round-2025-results',
    rule(
      /* says */ [
        'A winner is not yet a licence holder',
        'This site has not confirmed whether any licence',
        'The 37 blocks went to 31 winning companies',
      ],
      /* ask */ [
        '2025',
        'w[oi]n(s|ners?|ning)?|successful|awarded',
        'licen[cs]es?|ppls?|leases?|paper|titles?',
        'yet|already|got|get|gotten|received?|granted|issued|have|has|given',
      ],
      /* not */ `${money}|which companies|list|names|how long|2024|2026|nmdpra`,
      /* also */ `${story}|how many|blocks?|were|are|actually|taken|bid round|round|companies|that|the|bids?|their`,
    ),
  ],
];
