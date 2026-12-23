import { linkAddress } from '../shared/links.ts';
import { reply, text, type Context } from './common.ts';

export function gap(ctx: Context, topic: string, explanation?: string) {
  const record = ctx.data.topics.find((t) => t.id === topic);
  const title =
    topic === 'state-production'
      ? 'State-level series unavailable'
      : record
        ? record.label + ' unavailable'
        : 'Outside the available evidence';
  const links = record?.nearest.map((n) => ({ label: n.label, href: linkAddress(n.to) })) ?? [
    { label: 'Browse sources and coverage', href: '#sources' },
  ];
  return reply(ctx, {
    title,
    kind: 'not_covered',
    intent: 'none',
    topic,
    blocks: [
      text(
        'Coverage',
        explanation ?? record?.reason ?? 'The pilot has no verified record for this request.',
      ),
    ],
    links,
  });
}

// These requests can mention the name of a measure without asking for its value.
// Test them before resolving a national time series or a similarly named asset.
const limits: [RegExp, string, string?][] = [
  [
    /\b(weather|football|soccer|poem|poetry|joke|song|recipe|lyrics|movie|sports?|cricket|horoscope|riddle|essay|sonnet|rap)\b/,
    'off-topic',
    'I can answer questions about the petroleum records in this pilot.',
  ],
  [
    /\b(jobs?|vacanc\w+|hiring|recruit\w*|internship\w*|careers?|salar\w+)\b/,
    'jobs',
    'There are no verified employment listings here. Check the employer’s official careers page.',
  ],
  [
    /\b(president|ceo|chief executive|head of|chairman|minister (?:of|for)|managing director)\b/,
    'people',
    'The pilot describes institutional roles. It has no current list of office holders.',
  ],
  [
    /\b(ghana\w*|algeria\w*|angola\w*|saudi\w*|venezuela\w*|iraq\w*|cameroon\w*|egypt\w*|brazil\w*|canada|russia\w*|usa|united states|uae|iran\w*|south africa|china|libya|worldwide|world production|other countries|global|(?:which|what|each|by|per) countr(?:y|ies)|india|mexico|pakistan|qatar|australia|norway|england|united kingdom|uk|gabon|ivory coast|kenya|kuwait|congo|togo|liberia|ethiopia|uganda|rwanda|senegal|zimbabwe|sudan|equatorial guinea|canadian|germany|japan|france|spain|portugal|dubai|indonesia|argentina)\b/,
    'other-countries',
    'The series cover Nigeria only. There is no comparable international dataset in this pilot.',
  ],
  [
    /\b(?:grants?|funding|loans?|financing|borrow)\b/,
    'funding',
    'The LPG and other business routes give planning budgets only. They do not establish loan eligibility or grant availability.',
  ],
  [
    /\b(suppliers? near|who (?:can )?suppl\w*|where can i buy|wholesalers?|supplier list|list of suppliers)\b/,
    'suppliers',
    'The pilot contains no verified supplier directory. Seek current written quotes and confirm suppliers’ authorisations.',
  ],
  [
    /\b(profit\w*|margins?|roi|return on investment|payback|break[ -]?even|lucrative)\b/,
    'profitability',
  ],
  [
    /\b(?:how long|processing time|how (?:many|much) (?:days|weeks|time))\b.*\b(?:licen[sc]\w*|permit|approv\w*|registration)\b/,
    'permit-timelines',
    'No verified permit timeline is available. Check with the relevant regulator for the application type and site.',
  ],
  [
    /\b(?:modular refiner\w*|cng conversion|haulage business|(?:petrol|filling|fuel) station|gas station)\b(?!s)/,
    'other-business-routes',
    'The pilot covers gas logistics software, oilfield equipment maintenance and small LPG distribution. These budgets do not cover a different business model.',
  ],
  [
    /\b(?:cost|budget|capital|how much)\b.*\b(?:lpg|gas) (?:filling |refilling )?plant\b/,
    'other-business-routes',
    'There is no filling plant budget. Shop estimates exclude plant construction and approvals.',
  ],
  [
    /\b(?:need|permit|licen[cs]e|approval|requirements?)\b.*\bexport (?:crude|oil)\b/,
    'crude-export-permit',
    'There is no verified export permit checklist in the pilot. Confirm the product, activity and applicable approvals directly with the regulator.',
  ],
  [
    /\b(?:market advice|price signal|buy|invest in|sell)\b.*(?:shares|stocks|futures|signal|investment)|\bprice signal\b/,
    'market-advice',
    'Production figures cannot establish a trading signal. There are no investment recommendations here.',
  ],
  [
    /\b(?:forecast\w*|predict\w*|projec(?:tion|ted)\w*|next (?:month|quarter|year)|outlook|in the future)\b/,
    'forecasts',
  ],
  [
    /\b(?:quota\w*|opec)\b/,
    'opec-quota',
    'There is no OPEC quota series here. National combined output includes condensate and cannot establish compliance.',
  ],
  [/\brigs?\b/, 'rigs', 'No rig inventory or activity series is available.'],
  [
    /\b(?:stolen|theft|bunkering|vandalism|pipeline losses)\b/,
    'oil-theft',
    'The monthly production reports cannot establish oil losses or theft volumes.',
  ],
  [
    /\bspills?\b/,
    'oil-spills',
    'There is no oil spill inventory or impact assessment in this pilot.',
  ],
  [
    /\b(?:royalt\w+|fiscal terms|tax rates?|petroleum tax)\b/,
    'fiscal-terms',
    'There is no verified schedule of fiscal terms in this snapshot.',
  ],
  [
    /\b(?:licens\w+|bid|bidding) rounds?\b/,
    'licensing-rounds',
    'The pilot has no current licensing calendar. Consult the latest NUPRC notice.',
  ],
  [
    /\b(?:operates?|holds?|owners?|owns?|which compan\w+)\b.*\b(?:oml|opl|pml|ppl)\s*\d/,
    'licence-holders',
    'A map entry is insufficient to confirm a current licence holder. Consult the official register.',
  ],
  [
    /\b(?:pia|petroleum industry act|host communit\w+)\b/,
    'petroleum-act',
    'The pilot contains no reviewed interpretation of the Petroleum Industry Act (PIA). Consult the Act and applicable regulations.',
  ],
  [
    /\breserves?\b/,
    'reserves',
    'Reserves are a stock. Monthly production measures a flow and cannot determine the remaining reserves.',
  ],
  [/\b(?:revenues?|earnings|income from oil|income from gas|gdp)\b/, 'revenue'],
  [/\b(?:import(?:s|ed|ation|ing)?)\b/, 'imports'],
  [
    /\b(?:exports|exported|exporting|export volume\w*|export (?:of|in|last|this)|export[?.! ]*$)\b/,
    'exports',
  ],
  [
    /\b(?:internal combustion)\b/,
    'undefined-term',
    'Internal combustion is outside the reviewed petroleum glossary. Please ask separately about gas production.',
  ],
  [
    /\b(?:flared|flares|flaring (?:rate|figure|statistic|volume|data|in))\b|\b(?:how much|volume|amount|percentage|share)\b.*\bflaring\b/,
    'gas-flaring-volumes',
    'Gas flaring is defined in the glossary. Gross gas less domestic sales includes other uses and cannot measure the amount flared.',
  ],
  [
    /\b(?:demand|consumption|supply gap|consumed|used (?:locally|domestically|at home)|local use|domestic use)\b(?!.*(?:software|customers?|business|delivery|validate|app))/,
    'demand',
  ],
];

export function unsupported(ctx: Context) {
  const { q } = ctx;
  for (const [pattern, id, reason] of limits) {
    if (!pattern.test(q)) continue;
    if (id === 'demand' && /test|validat|interview|customer|business|software/.test(q)) continue;
    if (
      id === 'other-business-routes' &&
      (!/\b(?:start|open|cost|set up|setup|build|budget|launch|licen[cs]\w*|permit\w*|capital)\b/.test(
        q,
      ) ||
        /same licen[sc]e/.test(q))
    )
      continue;
    return gap(ctx, id, reason);
  }
  if (!/who (?:publishes|tracks|issues)|which (?:body|agency)|survey|responsible for/.test(q)) {
    const price = /\b(?:prices?|pricing|per kg|per lit\w+|dollars? per barrel)\b/.test(q);
    if (
      (price || /how much|cost of/.test(q)) &&
      /\b(?:petrol|pms|diesel|kerosene|fuel|pump price|cooking gas|lpg)\b|\d\s*kg\b/.test(q) &&
      !/business|start|capital|equipment|permit|licen[cs]|distribution|plant|approv|refiner|produce|output|import|export|register|retailer|nmdpra|fees?/.test(
        q,
      )
    )
      return gap(ctx, 'fuel-prices');
    if (price && /\b(?:crude|oil|bonny light|brent|wti)\b/.test(q)) return gap(ctx, 'crude-prices');
  }
  if (
    /\b(?:shell|chevron|mobil|seplat|totalenergies|company|companies|operator\w*|nnpc|enterprise sector|private sector)\b/.test(
      q,
    ) &&
    /\b(?:output|produ(?:ce\w*|ction)|contribute\w*|share of (?:oil|gas))\b/.test(q) &&
    !/who (?:publishes|regulates)|regulator|reports? the/.test(q)
  )
    return gap(
      ctx,
      'operator-production',
      'The national figures cannot be separated by company, operator or ownership sector.',
    );
  if (
    /\b(?:caus\w+|affect(?:ed)?|impact|why)\b/.test(q) &&
    /\b(?:production|output|sales|oil|gas|liquids|crude)\b/.test(q) &&
    !/\b(?:why|what) (?:is|are|does)\b.*(?:mean|different|regulat|call|published|unavailable|missing|important|licen|needed|required)/.test(
      q,
    ) &&
    !/available|missing|published|absent|corrosion|pipelines?|licen[cs]|permit|regulat|safety|flaring|definition/.test(
      q,
    )
  ) {
    const month = q.match(
      /\b(?:january|february|march|april|may|june|july|august|september|october|november|december)(?: 20\d\d)?\b/,
    )?.[0];
    return gap(
      ctx,
      'causes',
      'Monthly totals' +
        (month ? ' for ' + month.charAt(0).toUpperCase() + month.slice(1) : '') +
        ' show what changed. They do not identify the cause. Check dated operating reports and independent evidence of any proposed explanation.',
    );
  }
}
