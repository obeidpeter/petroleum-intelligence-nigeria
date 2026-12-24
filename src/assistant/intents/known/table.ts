// What people ask in words of their own, and the sentence of the site that answers it. A search for
// shared words finds the wrong sentence when the question says "silent" and the text says "does not
// answer". A row knows what is asked, and the sentence comes from data/ as it stands there.

export interface Known {
  /** The record: "guide/<id>", "term/<id>", "event/<id>", "route/<id>" or "asset/<id>". */
  at: string;
  /** Part of each sentence that answers, in the order in which they are shown. */
  says: readonly string[];
  /** Each of these has to be in the question, in any order. They are written as for `has`. */
  ask: readonly string[];
  /** Any of these makes it another question. */
  not?: string;
  /**
   * The first line, when the sentence cannot stand alone. It has no figure. "…" stands for the
   * sentence from the words of `says` on.
   */
  title?: string;
  /** What the sentence means for a question that starts with "is", "may" or "do". */
  yes?: 'Yes' | 'No';
}

const bidding = 'bid(s|ding|der|ders)?|compan(y|ies)|appl(y|icants?)|i|we|win|consortium';
const silence =
  'silen(t|ce)|quiet|ignor(es?|ed|ing)|(not|never|no|without|has ?nt|did ?nt) (an? )?(answer(ed)?|repl(y|ied)|respon(d|ded|se)|heard|hear)|no (answer|reply|response)';
const station = '(filling |petrol |fuel )?(stations?|outlets?)';
const money =
  'how (much|big|large|high)|charges?|costs?|fees?|pay(s|ing)?|paid|price|amount|rates?';
const length =
  'how (long|fast|soon|quick(ly)?|many (working )?(days|weeks|months|years))|when|time';
const permit =
  '(nmdpra|nuprc) permits?|permits? (from|of|by) (nmdpra|nuprc)|service permits?|m?d?ogisp|(general|major|speciali[sz]ed) (service )?permits?';
/** Two lines of business that the regulations keep apart. */
const upstream = '(oil|gas|marginal)? ?fields?|upstream|oil production|(oil|gas) wells?|drilling';
const middle = 'pipelines?|depots?|refiner(y|ies)|midstream|terminals?';
const retail = `${station}|downstream|retail|fuel distribution`;

const consent = {
  at: 'guide/pia-licence-applications',
  says: [
    'A holder needs prior written consent',
    'Under the 2025 regulations a merger',
    'The holder first notifies',
  ],
};

/** Cylinders are filled at a plant and sold in a shop, and each has a licence of its own. */
const plantOrShop = {
  at: 'route/lpg-refilling-plant',
  says: ['LPG plant applications go through a separate approval pathway'],
  ask: [
    'licen[cs]es?|permits?|approvals?',
    '(gas )?(re)?fill\\w* plants?|(gas|lpg) plants?',
    '(small )?((cooking )?gas |cylinder |lpg )?shops?|category d',
  ],
  not: `${money}|petrol|diesel|cng`,
};

export const known: readonly Known[] = [
  // ---------- The licensing round ----------
  {
    at: 'guide/licensing-round-eligibility',
    says: ['One company may bid for no more than', 'Bids through affiliates or nominees'],
    ask: ['how many|maximum|most|limit|as many|more than \\w+', 'blocks?', bidding],
    not: `${money}|(on )?offer(ed)?|available|won|winners?|2025|category|guarantee`,
  },
  {
    at: 'guide/licensing-round-eligibility',
    says: [
      'do not agree on how many applicants',
      'The guidelines allow two',
      'and put it at three',
    ],
    ask: ['technical partners?', 'how many|maximum|most|limit|more than \\w+|two|three|several'],
    not: `${money}|years?|experience|share\\w*|2025|guarantee`,
    title: 'The guidelines let a technical partner support two applicants at most',
  },
  {
    at: 'guide/licensing-round-fees',
    says: [
      'the bid application fee is',
      'The questions and answers on the portal say that the fees',
    ],
    ask: [money, 'bid(s|ding)?'],
    not: 'guarantee|bonus|data|rent|report|sign|won|winners?|2025|account|regist\\w*|own\\w*|share\\w*|nigerian|foreign',
  },
  {
    at: 'guide/licensing-round-fees',
    says: ['The fee to lease data is separate'],
    ask: ['leas(e|es|ing)|buy(ing)?|get|for|access', 'data', money],
    not: 'data protection|report|view(ing)?|customers?|records?',
    title: 'The guidelines do not state the fee to lease data',
  },
  {
    at: 'guide/licensing-round-fees',
    says: ['The guidelines quote rents', 'so it shows no rent amount'],
    ask: ['((yearly|annual) )?rents?', 'blocks?|round|acreage|licensing|prospecting'],
    title: 'This site shows no rent amount',
  },
  {
    at: 'guide/licensing-round-fees',
    says: ['The signature bonus offered must be between', 'An offer at the upper limit'],
    ask: ['signature bonus(es)?', `${money}|range|minimum|maximum|size|least|most`],
    not: 'guarantee|2025|won|when|by when|mean|refund\\w*|how (long|soon)|deadline|days',
  },
  {
    at: 'guide/licensing-round-timetable',
    says: ['A winning bid is not yet a licence', 'NUPRC sends an offer letter'],
    ask: ['signature bonus|bonus', `${length}|deadline|days|due|after`],
    not: 'guarantee|2025|how much|mean',
    title: 'The signature bonus is due with the other conditions of the offer letter',
  },
  {
    at: 'guide/licensing-round-bids',
    says: ['is valid for', 'A bid without it is rejected'],
    ask: ['bid (guarantee|bond|security)|guarantee', `${length}|valid|run|last`],
    not: `2025|supply|refinery|${money}|percent`,
    title: 'The bid guarantee …',
  },
  {
    at: 'guide/licensing-round-bids',
    says: ['The bid guarantee equals', 'A bid without it is rejected'],
    ask: [
      'bid (guarantee|bond|security)|guarantee',
      `${money}|${length}|valid|run|last|size|percent`,
    ],
    not: '2025|supply|refinery',
  },
  {
    at: 'guide/licensing-round-eligibility',
    says: ['the operator holds at least', 'Companies may apply as a consortium'],
    ask: [
      'operator',
      'consortium|partners?|group|joint',
      'shares?|holds?|stake|percent|smallest|least|minimum',
    ],
    not: 'technical',
  },
  {
    at: 'guide/licensing-round-eligibility',
    says: [
      'A company registered in Nigeria or abroad may apply',
      'The licence itself can be granted only',
    ],
    ask: [
      'nigerians?|foreign\\w*|local|indigenous|abroad',
      'own(s|ed|ership)?|shares?|sharehold\\w*|compan(y|ies)|investors?|firms?',
      'bid(s|ding|der|ders)?|blocks?|licensing round',
    ],
    not: '2025|won|winners?|content|how much (is|does)|cost|fees?',
  },
  {
    at: 'guide/licensing-round-eligibility',
    says: ['By their example, two blocks', 'Only the explanatory notes count it'],
    ask: [
      'two|2|several|more than one|each',
      'blocks?',
      'fund(s|ing)?|money|capital|finance',
      'show|need|prove|have|require\\w*',
    ],
    not: 'deep|frontier|onshore|bonus|rent',
  },
  {
    at: 'guide/licensing-round-2025-results',
    says: [
      'NUPRC said that final awards follow',
      'This site has not confirmed whether any licence',
    ],
    ask: [
      '2025',
      'round',
      'over|ended|ends?|finish(ed)?|status|state|concluded|completed?|licen[cs]es? (been )?(granted|issued)',
    ],
    title: 'The winning bidders are named, and no licence from the round is confirmed here',
  },

  // ---------- Licences of NMDPRA ----------
  {
    at: 'guide/pia-licence-applications',
    says: [
      'The section on licences does not say what happens',
      'The Act also has a general rule',
      'This site has not confirmed that the rule',
      'Ask the Authority for its decision',
    ],
    ask: [
      silence,
      'nmdpra|authority|licen[cs]es?|regulator|application|deadline|station|plant|depot',
    ],
    not: 'nuprc|commission|upstream|minister|transfer|lease|field development',
    title: 'It is not confirmed that silence counts as approval of a licence',
  },
  {
    at: 'guide/pia-commission',
    says: ['Where the Act or a regulation sets no time limit', 'If it refuses to communicate'],
    ask: [silence, 'nuprc|commission|upstream'],
    not: 'minister|transfer|development plan',
  },
  {
    ...consent,
    ask: [
      'pass|transfer(s|red|ring)?|give|hand|sell|assign|move|share',
      'licen[cs]e|permit',
      'to|over',
      'another|other|new owner|some(one| one|body)|anybody|buyer|brother|sister|son|friend|third party',
    ],
    not: `nuprc|leases?|prospecting|upstream|mining|${money}|penalt\\w+|gas to|petrol to`,
  },
  {
    ...consent,
    ask: [
      'can|may|could|how|possible|allowed',
      '(transfer|sell|assign|pass on|give away) (my |our |the |a |his )?((depot|station|filling station|retail|lpg|nmdpra) )?(licen[cs]e|permit)',
    ],
    not: `nuprc|leases?|blocks?|prospecting|upstream|mining|${money}|penalt\\w+|without`,
  },
  {
    at: 'guide/pia-overview',
    says: ['began on'],
    ask: [
      'when|(what|which) (year|date|day|month)',
      'sign(ed)?|pass(ed)?|enact(ed)?|assent\\w*|(become|became|made|into|a) law',
      'pia|petroleum industry act',
    ],
    not: 'sections?|chapters?|regulations?|amend\\w*|memorandum',
    title: 'This site does not say when the Petroleum Industry Act was signed or passed. The Act …',
  },
  {
    at: 'guide/pia-midstream-downstream-licences',
    says: ['ends on 31 December', 'An application to renew is due'],
    ask: [
      'how often|every year|each year|yearly|annually',
      'pay|paid|renew(ed|al)?|fees?',
      'licen[cs]es?',
    ],
    not: 'nuprc|leases?|blocks?|prospecting|exploration|upstream|mining|rent|penalt\\w+|how much|import\\w*|flar\\w*|driver',
    title: 'A licence of NMDPRA …',
  },
  {
    at: 'guide/pia-midstream-downstream-licences',
    says: ['do not let one company do', 'had until', 'The Authority can extend this'],
    ask: ['compan(y|ies)', upstream, `${middle}|${retail}`],
    not: `service|${money}|suppl(y|ies|ier)|list|which|biggest|near|maintenance|contractors?`,
    title:
      'Upstream, midstream and downstream work each need a company of their own, unless the Act allows it',
  },
  {
    at: 'guide/pia-midstream-downstream-licences',
    says: ['The Authority can extend this', 'do not let one company do', 'had until'],
    ask: ['compan(y|ies)', middle, retail],
    not: `service|${money}|suppl(y|ies|ier)|list|biggest|near|maintenance|contractors?|sell`,
    title:
      'Midstream and downstream work each need a company of their own, unless NMDPRA approves one for both',
  },
  {
    at: 'guide/pia-midstream-downstream-licences',
    says: ['A licence ends on 31 December', 'An application to renew is due'],
    ask: [
      'licen[cs]es?|permits?',
      'how long|how many (years|months)|when|which (day|date)',
      'last|valid|ends?|expires?|run out|good for',
      '(?<!oil |gas )(depots?|refiner(y|ies)|jett(y|ies)|storage terminals?|gas plants?|blending plants?|processing plants?|nmdpra)',
    ],
    not: 'service permit|m?d?ogisp|construct\\w*|establish|build|take|get|issue|lpg|payments?|pay|paid|fees?|trucks?|driver|tankers?',
  },
  {
    at: 'route/filling-station',
    says: [
      'A licence to establish does not allow building',
      'The order is site approval',
      'The gazetted penalties are',
    ],
    ask: [
      'build(ing)?|construct(ing|ion)?|start(ing)? work',
      'licen[cs]es?|approvals?|permits?|permission|establish',
      'before|without|once|after|while|until|still|with(?= (the |a |my )?licen[cs]e to establish)|only',
    ],
    not: `lpg|gas|cng|refinery|depot|blending|pipeline|plant|${length}|which|what (licen|permit|do i need)|difference|earlier|first|then`,
    title: 'Building may start only with the licence to construct',
    yes: 'No',
  },
  {
    at: 'route/lpg-refilling-plant',
    says: ['The order is site approval', 'The Operations Regulations set a penalty of'],
    ask: [
      'build(ing)?|construct(ing|ion)?|start(ing)? work|one licen[cs]e|(licen[cs]e )?enough',
      'licen[cs]es?|approvals?|permits?|permission',
      'lpg|gas|plant',
      'before|without|once|after|enough|one|only',
    ],
    not: `cng|refinery|blending|pipeline|station|${money}|${length}`,
    title: 'A plant needs three licences: to establish, to construct and to operate',
    yes: 'No',
  },
  {
    at: 'route/filling-station',
    says: ['The order is site approval', 'A licence to establish does not allow building'],
    ask: [
      '(licen[cs]e to |lt)(establish|construct|e|c)',
      '(licen[cs]e to |lt)(construct|operate|c|o)|operate',
      'difference|vs|versus|earlier|first|then|order|comes?|before|after|next|between',
    ],
    not: `lpg|plant|cng|refinery|${money}|valid|last`,
    title:
      'First the licence to establish, then the licence to construct, then the licence to operate',
  },
  {
    at: 'route/filling-station',
    says: ['Needed before the first sale', 'for operating without one'],
    ask: [
      'sell(ing)?|open(ing)?|operat(e|ing)|trade|trading',
      'licen[cs]e|approval|permit',
      'before|without|while|until|still waiting',
      `${station}|fuel|petrol|diesel`,
    ],
    not: `lpg|cng|plant|how|what|which|penalt\\w+|fines?|fined|punish\\w*|pay|happens?|what if|tanker|truck|transfer|cylinders?`,
    title: 'The licence to operate is needed before the first sale',
    yes: 'No',
  },
  {
    at: 'route/filling-station',
    says: [
      'Using a service company that NMDPRA has not accredited',
      'licence holders may use only service companies',
    ],
    ask: [
      'contractors?|(service )?compan(y|ies)|firms?|vendors?',
      'us(e|es|ed|ing)|hir(e|es|ed|ing)|engag(e|es|ed|ing)|employ(s|ed|ing)?|bring in',
      '(un|not |no |never |without )(\\w+ ){0,3}?(licen[cs]ed?|accredit(ed|ation)?|permits?|approv(ed|al))|(unaccredited|unlicensed|unapproved)|not accredited|has not (accredited|approved|licensed)',
    ],
    not: 'nuprc|upstream|ncdmb',
  },
  {
    at: 'route/filling-station',
    says: ['Each tank then needs a calibration', 'failing to calibrate a tank'],
    ask: [
      '(without|no|not|skip|fail(ed|ing|s)?|never) (\\w+ ){0,3}?calibrat\\w+|uncalibrated',
      'tanks?|station|outlet',
    ],
    title: 'Each tank needs a calibration',
    yes: 'No',
  },
  {
    at: 'route/filling-station',
    says: [
      'The Act requires the application to include a plan',
      'The fee schedule lists',
      'NMDPRA may leave some licence holders out',
    ],
    ask: [
      'decommission\\w*|abandonment|closing plan|closure plan',
      'plan',
      'skip|need|must|required?|without|avoid|leave out|allowed|have to|necessary|optional',
      station,
    ],
    not: 'fund|lpg|cng|upstream',
    title: 'The application has to include the plan, and NMDPRA may leave some licence holders out',
  },
  {
    at: 'term/subsidy',
    says: ['its removal was announced on'],
    ask: [
      '(fuel |petrol |pms )?subsid(y|ies|i[sz]ed)',
      '^(is|na|has|have|do|does|did|are|was|dem)|still|again|remov(ed?|al|ing)|end(ed)?|stop(ped)?|scrap(ped)?|cancel(l?ed)?|gone|back|when|any|left|exists?|now|bring',
    ],
    not: `how (much|many)|costs?|amount|spen(d|t|ding)|who|why|mean(s|ing)?|gas subsidy|electricity|kerosene|diesel|between`,
    title: 'Petrol subsidy: the World Bank reports that …',
  },
  {
    at: 'term/royalty',
    says: ['Royalty is a payment to the Government on the petroleum a company produces'],
    ask: ['who|compan(y|ies)|producers?', 'pay(s|ing)?|paid|owes?', 'royalt(y|ies)'],
    not: `to$|rates?|percent|how|when|late|deadline|due|gas|nnpc|receiv\\w*|collect\\w*|gets?|to who(m)?|bid\\w*|taxe?s?`,
    title: 'The company that produces the petroleum pays the royalty to the Government',
  },
  {
    at: 'term/decommissioning-fund',
    says: [
      'Downstream facilities pay into a fund only if',
      'A decommissioning and abandonment fund holds',
    ],
    ask: ['fund', 'clos(e|ing|ure)|decommission\\w*|abandon\\w*', `${station}|downstream`],
    not: 'when|due|statement|deadline',
  },
  {
    at: 'route/filling-station',
    says: ['This page gives no distance', 'Ask the NMDPRA field office about the distance'],
    ask: [
      'how (far|close|near)|distance|metres (from|between)',
      station,
      'next|another|other|nearest|new|schools?|houses?|homes?|between|each|apart|away|church|mosque|hospital|power lines?|neighbou?rs?',
    ],
    not: 'terminal|depot is|refinery|\\d+',
    title: 'No distance is given here, because no official document that states one was found',
  },
  {
    at: 'route/filling-station',
    says: ['You are buying an existing outlet', 'Transfer needs NMDPRA’s consent'],
    ask: [
      'buy(ing)?|tak(e|ing) over|purchas(e|ing)|acquir(e|ing)',
      'existing|old|used|second hand|running|from (the|an?) owner',
      `${station}`,
      'check|before|careful|look|know|need|risks?|papers|documents',
    ],
    title: 'Check that the licence, the tank calibration and the tax records match',
  },
  {
    at: 'route/filling-station',
    says: ['Nobody under 18 may work'],
    ask: [
      '(over|above|at least|older than) 18|(minimum|lowest) age|how old|what age',
      'work(s|ing)?|employ|hire|attendants?|staff',
    ],
    not: 'cylinders?|station (is|be)|tank',
    yes: 'Yes',
  },
  {
    at: 'route/filling-station',
    says: ['Nobody under 18 may work', 'train all staff under MISTDO'],
    ask: [
      '(1[0-7]|under 18|minors?|children|child|teenagers?|underage|boys?|girls?)( years? old)?',
      'work(s|ing)?|employ|hire|attendants?|job',
    ],
    not: 'husband|father|brother|\\d+ (litres|tonnes|days|workers|staff)',
    yes: 'No',
  },
  {
    at: 'guide/pia-fuel-supply-and-retail',
    says: ['It must publish its prices', 'A holder of a product distribution licence sells'],
    ask: [
      'publish|display|show|post',
      'have to|must|need|should|required?',
      `prices?|what|${station}`,
    ],
    not: 'gas|commission|nmdpra|nuprc|cng|register|report',
    title: 'The holder of a product distribution licence must publish its prices',
  },
  {
    at: 'route/petroleum-haulage',
    says: [
      'The documents read do not say whether a haulier',
      'The Act requires a licence for the distribution',
    ],
    ask: ['distribution licen[cs]e', 'trucks?|tankers?|haul\\w*|carr(y|ies|ying)|transport\\w*'],
    not: `${money}|valid|last`,
    title: 'The documents do not say, so ask NMDPRA in writing',
  },
  {
    at: 'guide/pia-strategic-stocks',
    says: [
      'The Act and the regulations do not state a rate in use',
      'It cannot be more than',
      'The Authority must publish the amount',
    ],
    ask: ['strategic|stocks?|reserve', 'levy', 'rates?|how much|percent|current|now|size'],
    title: 'No rate in use is confirmed here, only the upper limit',
  },
  {
    at: 'guide/pia-strategic-stocks',
    says: ['The law provides for a national reserve', 'build the reserve in steps'],
    ask: [
      '(national |strategic |emergency )(fuel |petrol |petroleum )?(reserves?|stocks?|stockpile)',
      'how (long|many|much|big|large)|days|last|size',
    ],
    not: 'levy|oil reserves|gas reserves|proved',
  },
  {
    at: 'guide/pia-fuel-and-gas-prices',
    says: ['fine it up to', 'The Authority can order a company to stop'],
    ask: [
      '(price|prices) (fixing|rigging)|fix(ing|es)? (the )?prices?|cartels?|collu\\w+|anti competitive|monopol\\w+|unfair competition',
    ],
    not: 'who fixes|how (are|is|does|do)',
  },
  {
    at: 'guide/pia-consumer-protection',
    says: [
      'Each licence holder must also keep a customer service desk',
      'The Authority also receives complaints',
      'They can be about prices',
    ],
    ask: [
      'complain(s|t|ts|ing)?|(money|cash|change) back|refund(ed|s)?|cheat(ed|ing|s)?|scam(med)?|(bad|dirty|fake|adulterated|watery) (fuel|petrol|diesel|gas|kerosene)|water (in|inside) (the |my )?(fuel|petrol|diesel)|refused to (give|sell|refund)|(sold|gave) (me|us) (less|bad|short|half|fake|dirty|water\\w*)|short(ed|changed)? (me|us)',
      `${station}|fuel|petrol|diesel|gas|cylinders?|prices?|supplier|sellers?|who|body|where|how|agency|depot|marketer|attendant`,
    ],
    not: 'flar\\w*|pollut\\w*|noise|neighbou?r|landlord|community|spill|oil company|deadline|bid|round|application|permits?|licen[cs]e|(nmdpra|nuprc|official) fees?|penalt\\w+|fined?',
    title: 'Complain to the supplier first, and then to NMDPRA',
  },

  // ---------- Permits for service companies, training and marks ----------
  {
    at: 'route/upstream-service-company',
    says: ['The guide gives three working days'],
    ask: [length, permit, 'nuprc|upstream'],
    not: `valid|last|expires?|good|renew\\w*|when do|when does|${money}`,
  },
  {
    at: 'route/gas-logistics-software',
    says: ['The PDF guide gives three working days'],
    ask: [length, permit, 'nmdpra|downstream|midstream'],
    not: `valid|last|expires?|good|renew\\w*|when do|when does|two years|${money}`,
  },
  {
    at: 'route/oilfield-equipment-maintenance',
    says: [
      'Both regulators ask for a certificate of incorporation',
      'A business name is not accepted',
    ],
    ask: ['papers?|documents?|paperwork|certificates?|what (do|does) .* (want|ask|need)', permit],
    not: `${money}|${length}|valid|difference|category|equipment certificate`,
  },
  {
    at: 'guide/pia-service-permits',
    says: [
      'A permit ends one year after the date it was issued',
      'The 2025 regulations ask for the renewal',
    ],
    ask: [
      `${permit}|(an?|my|our|the) permit`,
      'valid|good for|lasts?|years?|expires?|how long (is|does)',
      'one|two|three|\\d+ (years?|months?)|how long|when|years?|valid',
    ],
    not: `${money}|payments?|issued|granted|working|fast|take|(export|import|building|driving|drilling|flar\\w*|construction) permit|permit (for|to) (an? |the )?(?!company|service|contractor)\\w+`,
  },
  {
    at: 'route/oilfield-equipment-maintenance',
    says: ['The guidance notes give 15 working days', 'It asks for audited accounts'],
    ask: [length, 'equipment certificate|ncec|content equipment'],
    not: 'valid|last|expires?|good|renew\\w*',
  },
  {
    at: 'route/lubricants-distribution',
    says: ['The page asks for CAC registration', 'Ask the supplier for its certificates'],
    ask: [
      'son|standards organi[sz]ation',
      length,
      'regist\\w+|approv\\w+|certif\\w+',
      'lub\\w+|oils?|products?|brand',
    ],
    not: 'valid|last|expires?',
  },
  {
    at: 'route/lubricants-distribution',
    says: [
      'Goods that SON regulates also need a product certificate',
      'The SON page does not name lubricants',
    ],
    ask: ['soncap'],
    not: `${money}|mean|stand for`,
    title: 'SONCAP is asked for goods that are imported',
  },
  {
    at: 'route/filling-station',
    says: [
      'Generally two years for each certificate',
      'Failing to train staff',
      'Required for staff of filling stations',
    ],
    ask: [
      'mistdo|(safety )?train(ing|ed)?|retrain',
      `${length}|every year|yearly|each year|good for|valid|lasts?|expires?|again|how often`,
    ],
    not: `register|${money}|drivers?|trucks?|tankers?`,
    title: 'Generally every two years, because a certificate lasts that long',
  },
  {
    at: 'route/petroleum-haulage',
    says: [
      'Required for truck drivers and their assistants',
      'Failing to train drivers',
      'Generally two years for each certificate',
    ],
    ask: [
      'train(ing|ed)?|mistdo|course',
      '(tanker |truck |lorry )?drivers?|motor boys?',
      'need|must|required?|have to|should|compulsory|necessary',
    ],
    yes: 'Yes',
  },
  {
    at: 'route/inspection-and-calibration',
    says: ['It also allows only one or two services on most permits'],
    ask: ['how many|more than one|several|two|both|all', 'services', permit],
    not: `${money}|${length}|categor(y|ies)|nuprc|ogisp`,
    title: 'The Word edition of NMDPRA’s guide allows one or two services on most permits',
  },
  {
    at: 'route/cng-refuelling',
    says: ['A workshop does not pay the station fees'],
    ask: ['workshops?', 'fees?|pay', 'not|never|without|station fees'],
    not: 'refund\\w*|accredit\\w+|naddc|penalt\\w*|fined?|late|if i',
  },
  {
    at: 'route/cng-refuelling',
    says: [
      'The page gives no requirements, fee or processing time',
      'The Council accredits conversion workshops',
    ],
    ask: ['naddc|accredit\\w+', 'workshops?|conversion|cng', `${money}|${length}|requirements?`],
    title: 'The page of the Council gives no fee, requirement or time',
  },
  {
    at: 'route/oilfield-equipment-maintenance',
    says: ['The charter gives three working days and says', 'NCDMB opens the account on request'],
    ask: ['nogic|jqs|joint qualification', `${money}|free`],
    title: 'The charter of NCDMB says that there is no fee',
  },
  {
    at: 'route/filling-station',
    says: [
      'Required for an outlet with less than 270,000 litres',
      'An outlet with 270,000 litres or more needs',
      'Ask NMDPRA which studies your outlet needs',
    ],
    ask: [station, 'eia|environment\\w* (impact |site )?(assessment|stud(y|ies)|report)|mesa'],
    not: `${money}|penalt\\w*|fined?|who|how (long|often)|litres|tonnes`,
    title: 'Which environmental study a station needs depends on how much it stores',
  },
  {
    ...plantOrShop,
    ask: ['same', ...plantOrShop.ask],
    yes: 'No',
  },
  {
    ...plantOrShop,
    ask: ['different|separate|another|also', ...plantOrShop.ask],
  },
  {
    at: 'event/data-protection-audit-return',
    says: ['A company set up after 12 June 2023 files the first return within 15 months'],
    ask: ['(data (protection )?|ndpc )(audit )?returns?|audit returns?', 'first|new'],
    not: money,
  },
  {
    at: 'route/lpg-distribution',
    says: ['gives a steel cylinder for cooking gas a life of 15 years'],
    ask: ['cylinders?|gas bottles?', 'old|age|life|lifespan|how long|years|expires?'],
    not: `${money}|cng|vehicle|car|gas (is|be) in|petrol|diesel|kerosene|how long (does|do|will|can) .*(gas(?! (cylinders?|bottles?))|kg)|finish\\w*|before .* (finish|empty)`,
  },
  {
    at: 'route/petroleum-haulage',
    says: ['which is read here as bulk road vehicle'],
    ask: ['brv'],
    title: 'BRV is read here as bulk road vehicle',
  },

  // ---------- The Act ----------
  {
    at: 'term/carried-interest',
    says: [
      'A carried interest is a share in a project whose holder',
      'The Government then refunds',
    ],
    ask: ['carried interest', `${money}|government|nnpc|up front|upfront`],
    not: 'what is a carried interest',
    title: 'Nothing up front: the Government refunds its share of the costs later',
  },
  {
    at: 'guide/pia-host-community-money',
    says: ['The yearly contribution is', 'Capital spending and depreciation'],
    ask: [
      'communit(y|ies)|villages?',
      'profits?|revenue|income|earnings',
      'shares?|percent|get|receive|paid|part|entitled',
    ],
    title: 'Not of the profit: the contribution is a share of what the company spent on operations',
  },
  {
    at: 'guide/pia-host-community-money',
    says: ['If vandalism, sabotage or civil unrest', 'This does not apply when the cause'],
    ask: [
      'vandal\\w*|sabotag\\w*|destroy(s|ed)?|damag(e|es|ed|ing)|break(s|ing)?|burst',
      'pipelines?|facilit(y|ies)|equipment|wells?|property',
      'pays?|costs?|repairs?|bears?|happens?|loses?|money|who',
    ],
    not: 'report|penalt\\w+|jail|prison|calls?',
  },
  {
    at: 'guide/pia-taxes-and-royalties',
    says: [
      'This tax does not apply to natural gas',
      'Hydrocarbon tax is charged on profits from crude oil',
    ],
    ask: ['hydrocarbon tax', '(natural )?gas'],
    not: 'rates?',
    title: 'Hydrocarbon tax does not apply to natural gas',
    yes: 'No',
  },
  {
    at: 'guide/pia-penalties',
    says: [
      'The person then has 30 days to respond',
      'For breaches named in the Act',
      'They must first give notice',
    ],
    ask: [
      'penalt(y|ies)|fines?',
      'notice|respond|answer|reply|object|contest|challenge|defend',
      `${length}|days|deadline`,
    ],
  },
  {
    at: 'guide/pia-nigerian-content',
    says: [
      'A Nigerian company, in this Act',
      'The Nigerian Content Development and Monitoring Board',
    ],
    ask: [
      'nigerian|local|indigenous',
      'own(ed|ers|ership)?|sharehold\\w*|shares?',
      'compan(y|ies)|firm',
      'makes?|counts?|content( law| act)?|qualif\\w+|ncdmb|considered',
    ],
    not: `bid(s|ding|der)?|blocks?|round|certificate|service permit`,
  },
  {
    at: 'guide/pia-exploration-and-prospecting-licences',
    says: ['Deep offshore means water deeper than'],
    ask: ['deep (offshore|water)|deepwater|offshore', 'how deep|depth|metres'],
    not: 'which|list|well',
  },
  {
    at: 'guide/pia-nnpc-limited',
    says: ['suspended both deductions from', 'Under the Act, money from profit oil'],
    ask: [
      'frontier (exploration )?fund',
      `stop(s|ped)?|suspend(s|ed)?|end(s|ed)?|still|when|collect(s|ed|ing)?|since`,
    ],
  },
  {
    at: 'guide/pia-conversion',
    says: ['The contract had to be concluded by', 'A holder could choose to convert these'],
    ask: [
      'omls?|opls?|old (oil )?(licen[cs]es?|leases?|titles?)|(oil )?(mining|prospecting) (leases?|licen[cs]es?)',
      'convert(ed|ing)?|conversion',
      'when|deadline|dates?|last|until|late|by|how long',
    ],
    not: 'how many|cng|car|percent',
  },
  {
    at: 'event/estimated-tax-return',
    says: [
      'The tax is paid in monthly instalments',
      'For upstream companies this period is the calendar year',
    ],
    ask: [
      'instal?ments?',
      'tax|petroleum|upstream|oil compan(y|ies)|first|final|last|monthly|when',
    ],
    not: 'loan|cng|pay for|kit',
  },

  // ---------- The map ----------
  {
    at: 'asset/kaduna-refinery',
    says: ['covers only the refineries at'],
    ask: [
      'kaduna( refinery)?',
      '(nnpc )?(refinery )?partnerships?|(rehabilitation|repair|refinery) (deal|contract|agreement|programme|plan)|december (2026 )?(rehabilitation )?(deal|contract|agreement)',
    ],
    not: 'butane|lpg|cooking gas|where|who|when|capacity|depot',
    title: 'The partnership of December covers only the refineries at Warri and Port Harcourt',
    yes: 'No',
  },

  // ---------- Fees that stand in a sentence ----------
  {
    at: 'route/filling-station',
    says: ['The fee schedule also lists charges that apply when NMDPRA requires them'],
    ask: [
      '(spill|release) (or release )?((contingency|response) )?plans?|contingency plans?|site audits?|environmental evaluation( study)?',
      money,
    ],
    not: 'when|due|deadline|penalt\\w*|fined?|late',
  },
  {
    at: 'route/lpg-refilling-plant',
    says: ['Changing the plant later needs an authorisation', 'A change of storage capacity'],
    ask: [
      'modif\\w+|chang(e|es|ing)|expand(ing)?|expansion|alter(ing|ations?)?|enlarg\\w+|extend(ing)?|extension|upgrad\\w+',
      '(lpg|cooking gas|gas)( refill(ing)?| filling)? plants?',
      money,
    ],
    not: 'owner\\w*|name|transfer\\w*',
  },
  {
    at: 'route/inspection-and-calibration',
    says: ['for a new accreditation of an outside laboratory', 'Ask NMDPRA whether'],
    ask: ['lab(s|orator(y|ies))?', 'accredit\\w*', money],
    not: 'nuprc|iso|upstream',
  },
];
