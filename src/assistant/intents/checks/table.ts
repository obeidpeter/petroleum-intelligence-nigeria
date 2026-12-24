// What people want to check before they act or argue: does this count, is that allowed, is it still so.
// See ../rows.ts.
import { money } from '../known/patterns.ts';
import { rowsOf, rule } from '../rows.ts';

const buying = 'price|prices|how much is|cost of (a|one) (litre|kg|cylinder)';
const people =
  '(my|our|the|some|his|her|their) (father|mother|brother|sister|uncle|friend|boss|company|firm|partner|team|town|village|drivers?|house|shop|kitchen|side|area|street|lecturer|teacher|customers?|boys)|i|we|you|they|somebody|someone|anybody|is it (true|ok|okay|legal|allowed|right|correct)|nothing big|right there|straight|directly|just|early|late|this time|still';

export const checks = rowsOf([
  [
    'term/opec-quota',
    rule(
      /* says */ ['Condensate is left out', 'For Nigeria NUPRC compares it with crude oil alone'],
      /* ask */ [
        'condensates?',
        'quota',
        'counts?|counted|include[sd]?|part of|add(ed)?|left out|exclude[sd]?|with or without',
      ],
      /* not */ undefined,
      /* also */ `${people}|when|check|against|nigeria|opec|set|compare[sd]?`,
    ),
  ],
  [
    'guide/methods-rigs',
    rule(
      /* says */ [
        'November and December 2025 are printed as zero',
        'The site shows them as months without',
      ],
      /* ask */ [
        'rigs?|drilling',
        '0|zero|no rigs?|nothing|blank|empty|stop(ped)?',
        'november|december',
      ],
      /* not */ 'january|february|2024|2023|2026|how many|gas|spill\\w*|why',
      /* also */ `${people}|looked|look(ing)?|file|table|says?|show(s|n|ed)?|regulators?|nupr?c|month|all|did|in nigeria|2025`,
    ),
  ],
  [
    'guide/methods-satellite-flaring',
    rule(
      /* says */ [
        'The satellite figure is about',
        'The two can be compared for one year',
        'For 2021 the Nigerian flares',
        'NUPRC’s twelve months add up to',
      ],
      /* ask */ [
        'satellites?',
        'same|differ\\w*|match(es)?|agree|compare[sd]?|higher|lower|more|less|as much|confirm\\w*',
        'nuprc|government|regulators?|report(s|ed)?|official|companies|nigeria',
      ],
      /* not */ '202[02-9]|201\\d|spills?|nosdra|tracker|why|which',
      /* also */ `${people}|see|amount|gas|flar\\w*|burn(ing|t)?|figures?|what`,
      /* title */ 'In the one year that both cover: …',
    ),
  ],
  [
    'asset/akk',
    rule(
      /* says */ [
        'NNPC says that first gas reached Abuja',
        'the same release expects the whole pipeline',
      ],
      /* ask */ [
        'akk|ajaokuta|pipeline|gas',
        'kaduna|kano|abuja',
        'reach(ed|es)?|arrive[sd]?|get to|got to|deliver\\w*|complete[d]?|finish(ed)?|ready|start(ed)?|flow(ing)?',
      ],
      /* not */ `${buying}|how much|how many|cng|petrol|lpg|cooking gas|refinery|states?|who|route|diameter|length|long is`,
      /* also */ `${people}|hear|heard|say|when|new|e|go|don|now|yet|nnpc|natural`,
      /* title */ '…',
    ),
  ],
  [
    'asset/utm-floating-lng',
    rule(
      /* says */ [
        'A floating LNG plant that will use gas from',
        'off Akwa Ibom State',
        'announced the final investment decision on',
        'None of the sources listed here says that construction',
      ],
      /* ask */ ['floating (lng|liquefied natural gas)|flng', 'what|where|who|when|which'],
      /* not */ `${money}|capacity|jobs?|how many|train`,
      /* also */ `${people}|nnpc|plant|project|announced|this week|new|will|be|utm|nigeria|and`,
      /* title */ 'UTM floating LNG: …',
    ),
  ],
  [
    'guide/licensing-round-blocks',
    rule(
      /* says */ ['Schedule B of the guidelines names them in four categories'],
      /* ask */ [
        'blocks?',
        'sea|offshore|water|land|onshore|frontier|categor(y|ies)|kinds?|types?',
        'round|2026|offer(ed|ing)?|government|sale|bid(ding)?',
      ],
      /* not */ '2025|2024|2022|bonus|fees?|money|fund\\w*|how long|years|which blocks|names? of|states?|winners?|won|share|royalt\\w*',
      /* also */ `${people}|how many|are|in the|on|oil|of|nuprc`,
    ),
  ],
  [
    'event/safety-training-certificate-renewal',
    rule(
      /* says */ [
        'A certificate generally holds for two years',
        'To renew it, the holder registers',
      ],
      /* ask */ [
        'mistdo|safety training|(training|safety) certificates?',
        'expir\\w*|renew\\w*|valid(ity)?|for life|last|how long|refresher|again|run out|years?|good for',
      ],
      /* not */ `${money}|penalt\\w*|fines?|offshore|bosiet`,
      /* also */ `${people}|did|do|does|tanker|staff|20\\d\\d|or|that|certificate|training|minimum industry`,
    ),
  ],
  [
    'term/lpg-category-d',
    rule(
      /* says */ [
        'The fee schedule groups it with micro distribution centres',
        'Category D is NMDPRA’s licence class',
      ],
      /* ask */ [
        'category d|small (gas|lpg) (shop )?licen[cs]e',
        'how (many|much|big)|limit|maximum|most|up to|more than',
        'kg|kilos?|kilograms?|tonnes?|stock|store|keep|hold|capacity|cylinders?',
      ],
      /* not */ 'fees?|costs?|price|naira|pay|paid|₦',
      /* also */ `${people}|small|gas|cooking|lpg|licen[cs]e|category|one|can|at a time|allowed`,
    ),
  ],
  [
    'route/cng-refuelling',
    rule(
      /* says */ [
        'A workshop needs NADDC accreditation',
        'The Council accredits conversion workshops',
      ],
      /* ask */ [
        'conver(t|ts|ting|sion)\\w*',
        'cng|gas',
        'approv\\w*|licen[cs]e[sd]?|permits?|accredit\\w*|regist\\w*|allowed|permission',
      ],
      /* not */ 'my (own )?(car|bus|vehicle|keke)|price of|where can i|kit|loan|lpg|naira|dollars?',
      /* also */ `${people}|mechanic|workshop|motors?|cars?|vehicles?|start|business|benin|lagos|abuja|kano|which people|who|give|want|open|need|dey|go|for`,
    ),
  ],
  [
    'route/petroleum-haulage',
    rule(
      /* says */ ['Never move product between trucks on the road'],
      /* ask */ [
        'another (truck|tanker|vehicle|lorry)|truck to truck|between (two )?(trucks|tankers|vehicles)|(from|out of) (one|my|our|a|the) (\\w+ )?(truck|tanker)',
        'pump(ing)?|transfer\\w*|mov(e|ing)|offload\\w*|discharg\\w*|empty|emptying|trans-?load\\w*|decant\\w*|shift',
      ],
      /* not */ `depot|station tanks?|${buying}|how long|sell`,
      /* also */ `${people}|petrol|diesel|fuel|product|tanker|truck|developed|fault|broke down|broken|road|roadside|highway|lokoja|lagos|abuja|is it|can|may|into|there`,
    ),
  ],
  [
    'route/lpg-distribution',
    rule(
      /* says */ ['The Standards Organisation of Nigeria (SON) gives a steel cylinder'],
      /* ask */ [
        'cylinders?',
        'how (many years|long|old)|expir\\w*|life|life ?span|too old|test(ed)?|requalif\\w*|years',
        'made|manufactur\\w*|steel|expir\\w*|life|life ?span|old|supposed|safe|test(ed)?|requalif\\w*|use',
      ],
      /* not */ `${buying}|famil(y|ies)|household|people|finish|weeks?|months?|how many cylinders|composite|\\d+ ?kg|licen[cs]e|permit`,
      /* also */ `${people}|cooking gas|gas|lpg|made in|(19|20)\\d\\d|last|a|in|is|was|be|now`,
    ),
  ],
  [
    'route/upstream-service-company',
    rule(
      /* says */ [
        'General covers minor supplies and artisan work',
        'With the service charge, the portal asks',
      ],
      /* ask */ [
        'suppl(y|ies|ier|ying)|sell(ing)?',
        'gloves?|stationery|small items|minor|consumables?|boots|uniforms?|coveralls?|toiletries|food|safety wear|office',
        'categor(y|ies)|permits?|ogisp|licen[cs]e',
      ],
      /* not */ 'nmdpra|depot|gas plant|midstream|downstream|refiner\\w*',
      /* also */ `${people}|oil|producing|companies|company|which|nuprc|how much|per year|a year|yearly|items?|and|that|cost|fee|pay|small`,
    ),
  ],
  [
    'route/gas-logistics-software',
    rule(
      /* says */ [
        'Hardware and software management is a listed service',
        'Ask NMDPRA in writing which category applies, and whether hosted software',
      ],
      /* ask */ [
        'software|apps?|platform|web ?site|dashboard',
        'permits?|licen[cs]es?|approval|regist\\w*',
        'gas|lpg|fuel|petroleum|diesel|petrol|distributors?|depots?|nmdpra',
      ],
      /* not */ `${money}|how long|ndpc|data protection|naira`,
      /* also */ `${people}|built|build|made|use|track|deliver(y|ies)|never|touch|ourselves|need|do|from|for|sell`,
    ),
  ],
  [
    'route/inspection-and-calibration',
    rule(
      /* says */ ['The equipment must be owned by the applicant'],
      /* ask */ [
        'hir(e|ed|ing)|rent(ed|al|ing)?|leas(e|ed|ing)|borrow(ed|ing)?',
        'equipment|machines?|tools?|instruments?',
        'certificates?|ncdmb|ncec|nigerian content',
      ],
      /* not */ `${money}|offices?|premises|land|vessels?`,
      /* also */ `${people}|inspection|pipe|ultrasonic|will|accept(ed)?|count|for|do|with|use`,
    ),
  ],
  [
    'guide/pia-midstream-downstream-licences',
    rule(
      /* says */ [
        'The 2025 regulations also name lubricant refilling, the sale of diesel',
        'The 2025 regulations set a penalty of up to',
      ],
      /* ask */ [
        'diesel|ago|kerosene|dpk',
        'trucks?|tankers?|bowsers?|vans?|vehicles?',
        'sell(ing)?|suppl(y|ying)|deliver(ing|y)?|peddl\\w*',
        'can|may|licen[cs]e[sd]?|permits?|allowed|legal|illegal|without|need',
      ],
      /* not */ `${buying}|how (much|many)|margins?|profit|drivers?|lagos to|insurance|calibrat\\w*`,
      /* also */ `${people}|offices|estates|homes|houses|companies|generators?|station|small|from|to|any|having|people`,
      /* title */ 'The sale of diesel and kerosene from trucks is an activity that needs a licence, permit or authorisation',
    ),
  ],
  [
    'guide/pia-host-community-money',
    rule(
      /* says */ ['The yearly contribution is 3% of what the company actually spent'],
      /* ask */ [
        '3 ?%|3 percent|three percent|percent\\w*|share|how much',
        'host communit(y|ies)|communit(y|ies) trusts?|communit(y|ies)',
        'profits?|revenue|income|turnover|sales|production|spend(ing)?|expen\\w*|budget',
      ],
      /* not */ 'state|derivation|13|nddc|total|20\\d\\d|per person',
      /* also */ `${people}|oil|companies|company|must|have to|give|pay|to|of|their|every year|yearly|true`,
    ),
    rule(
      /* says */ [
        'If vandalism, sabotage or civil unrest damages',
        'This does not apply when the cause',
      ],
      /* ask */ [
        'spoil(s|t|ed)?|vandal\\w*|sabotage[sd]?|damage[sd]?|destroy(s|ed)?|br(eak|eaks|oke|oken)|blow(s|n)? up|burst|unrest|protests?|attack(s|ed)?',
        'communit(y|ies)|villages?|trusts?',
        'money|pays?|paid|reduc\\w*|los(e|es|t)|cut|deduct\\w*|entitle\\w*|funds?|less|get|contribution|bear|cost',
      ],
      /* not */ 'spills?|spilled|compensat\\w*|how much|jail|prison|arrest\\w*|court',
      /* also */ `${people}|if|when|pipelines?|facilit(y|ies)|oil|company|the|wey|suppose|come|to|go|will|for|happens?|what`,
    ),
  ],
  [
    'guide/pia-taxes-and-royalties',
    rule(
      /* says */ [
        'Onshore and in shallow water it is 5% on the first',
        'For converted and new titles, the royalty on oil',
      ],
      /* ask */ [
        'royalt(y|ies)',
        'barrels? a day|barrels per day|b/?d|bpd|bopd|all of it|whole|first|low(er)?|small(er)?|steps?|tranches?|bands?',
        'onshore|shallow( water)?|fields?|land',
      ],
      /* not */ 'deep( water| offshore)?|gas|marginal|old|2025|2024|frontier|price',
      /* also */ `${people}|new|tax|law|act|nigeria tax act|does|company|pay|on|under|an?|\\d+%?|percent|producing|rates?|output|production`,
      /* title */ 'The royalty rises in steps with the output of the field: …',
    ),
    rule(
      /* says */ ['The Nigeria Tax Act removed most of the fiscal chapter'],
      /* ask */ [
        'royalt(y|ies)|hydrocarbon tax|fiscal',
        'petroleum industry act|pia|2021',
        'still|in force|current|valid|chang\\w*|repeal\\w*|replac\\w*|up to date|apply|applies|correct',
      ],
      /* not */ 'gas flar\\w*|host|how much|what (is|are) the',
      /* also */ `${people}|gave|give|rates?|from|those|ones|the|act|are|in|now|today|2021`,
    ),
  ],
  [
    'guide/licensing-round-eligibility',
    rule(
      /* says */ [
        'A company registered in Nigeria or abroad may apply',
        'The licence itself can be granted only to a company incorporated',
      ],
      /* ask */ [
        'foreign(ers?)?|abroad|overseas|international|outside nigeria|no office in nigeria|not (registered|incorporated) in nigeria|british|american|chinese|indian|ghanaian|south african|french|canadian|(uk|us|dubai|ghana) (company|firm|investor)',
        'bid(ding|der|ders)?|apply|take part|join|participate|round|qualif\\w*',
        'blocks?|round|licen[cs]es?|leases?',
      ],
      /* not */ `${money}|2025|2024|won|winners?|nmdpra|share of|percent`,
      /* also */ `${people}|company|firm|with|office|in nigeria|oil|can|may|for|an?|investors?`,
    ),
  ],
  [
    'guide/pia-consumer-protection',
    rule(
      /* says */ [
        'The Authority also receives complaints from customers',
        'Each licence holder must also keep a customer service desk',
        'Checking the accuracy of metering pumps is one of the functions',
      ],
      /* ask */ [
        'report|complain(t|ts|ing)?|petition',
        'cheat(s|ed|ing)?|short(ed|ing|-?chang\\w*)?|not complete|no reach|less|adjusted|tamper\\w*|under-?deliver\\w*|bad (fuel|petrol)|adulterat\\w*|pumps?|meters?',
        'stations?|pumps?|petrol|fuel|litres?|filling',
      ],
      /* not */ 'pipeline|spill|electric\\w*|staff|share|how many|salary',
      /* also */ `${people}|who|where|to|for|dey|buy|bought|\\d+ litres|e|fit|them|can|do|when`,
      /* title */ 'NMDPRA receives complaints from customers and investigates them',
    ),
  ],
  [
    'guide/pia-strategic-stocks',
    rule(
      /* says */ [
        'The 2023 regulations let it name the products by notice',
        'NNPC said on 19 December 2026',
        'It named Suleja as the pilot site',
      ],
      /* ask */ [
        'emergency|strategic|back ?up|buffer|rainy day|reserve (stocks?|store|supply)',
        'stocks?|stores?|storage|reserves?|supply|tanks?',
        'petrol|fuel|petroleum|products?|diesel',
      ],
      /* not */ `${money}|levy|crude|proven|how many (litres|barrels)|days of|locations? of depots`,
      /* also */ `${people}|does|nigeria|government|keep|have|an?|of|for|when|breaks? down|down|country|is there`,
    ),
  ],
  [
    'term/bunkering',
    rule(
      /* says */ [
        'The 2025 regulations require a licence',
        'Bunkering is storing and supplying petroleum products',
        'People also use the word for stealing crude oil',
      ],
      /* ask */ [
        'bunkering',
        'crimes?|criminal|illegal|legal|lawful|licen[cs]e[sd]?|permits?|allowed|steal(ing)?|theft|offence',
      ],
      /* not */ `${money}|how (many|much|long)|arrest\\w*|lost|losses|barrels`,
      /* also */ `${people}|is|or|can|get|for it|business|do|need`,
      /* title */ 'The word has two meanings: with a licence bunkering is a business, and people also use it for stealing crude oil',
    ),
  ],
]);
