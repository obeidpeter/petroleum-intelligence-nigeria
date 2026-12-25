import { isAhead } from '../../shared/asset-words.ts';
import type { AskResponse, Context } from '../../assistant/contract.ts';
import { answerFrom, entryOf } from '../../assistant/intents/glossary/entry.ts';
import { prose, noQuery } from '../../assistant/respond/blocks.ts';
import { respond } from '../../assistant/respond/index.ts';
import { linkToRecord } from '../../assistant/respond/links.ts';
import { lowerFirst } from '../../assistant/respond/words.ts';
import { formatMoneyRange } from '../../shared/format.ts';
import { index } from './slots.ts';
import { idiom, isOffer, orOffer, propose, type Found, type Idiom } from './plan.ts';
import { namesOwner, type LeftOver } from './usage.ts';

type Ask = (s: string) => AskResponse;
const reading = { corrections: [], notUsed: [] };
function verified(r: AskResponse, ...entities: string[]) {
  if (
    r.kind === 'answer' &&
    r.citations.length &&
    entities.every((entity) => r.query.entities.includes(entity))
  )
    return r;
}
/**
 * For a plan that may only be offered, where the worker has the reply of one that stands: the
 * question, when the exact path answers it about the same records and with these words of them.
 */
function offered(ask: Ask, question: string, said: string, ...entities: string[]): Found {
  const r = verified(ask(question), ...entities);
  const texts = r && [r.title, ...r.blocks.map((b) => (b.type === 'text' ? b.text : ''))];
  if (texts?.some((text) => text.includes(said))) return { offer: question };
}

const definitions: readonly Idiom[] = [
  [
    /(?:what (?:do people|does the industry|do you|do we) mean by|what is meant by|what is the definition of|what is|help me understand|how should i read|explain|define) (?:the (?:term|word|phrase) )?entry/,
    'meaning',
    'what does entry mean',
  ],
  [
    /what does (?:the (?:term|word|phrase|abbreviation|acronym) )?entry (?:mean|refer to|stand for)/,
    'meaning',
    'what does entry mean',
  ],
  [
    /(?:what (?:sets|keeps) entry apart from entry|how (?:can|do) (?:i|we|you) (?:tell|set) entry (?:and|apart from) entry apart|what distinguishes entry from entry|how (?:does entry differ from entry|is entry different from entry)|(?:what is|explain) the (?:difference|distinction) between entry and entry)/,
    'contrast',
    'what is the difference between entry and entry',
  ],
];

const infrastructure: readonly Idiom[] = [
  [
    /who (?:has responsibility|is responsible) for (?:operating|managing|running) (?:the )?facility/,
    'operator',
    'who operates facility',
  ],
  [
    /(?:(?:what|which) (?:company|firm)|who) is (?:(?:listed|named|shown) as )?(?:the )?operator (?:of|for|at) (?:the )?facility/,
    'operator',
    'who operates facility',
  ],
  [
    /(?:what is (?:the )?(?:published |reported |stated )?(?:design |rated |nameplate )?(?:gas )?(?:processing )?capacity of (?:the )?facility(?: in (?:mmscf\/d|mmscfd|million standard cubic feet per day))?|what is (?:the )?facility rated to process (?:daily|per day|each day|a day))/,
    'capacity',
    'what is the stated capacity of facility',
  ],
  [
    /what is (?:the )?(?:published |reported |stated )?(?:nameplate |installed |design )?capacity of (?:the )?facility in (?:mw|megawatts)/,
    'capacity',
    'nameplate capacity for facility',
  ],
  [
    /what is (?:the )?facility (?:meant|designed|built) to (?:carry|transport|handle)/,
    'function',
    'what does facility handle',
  ],
  [
    /(?:in )?(?:what|which) state (?:is (?:the )?facility (?:based|situated|located)(?: in)?|(?:hosts|contains|is home to) (?:the )?facility)(?: (?:on the map|in the atlas))?/,
    'location',
    'what state hosts facility',
  ],
  [
    /(?:what|which) (?:sort|type|kind) of (?:work|activity|operations?) (?:takes? place|goes on|happens?) at (?:the )?facility/,
    'function',
    'what does facility handle',
  ],
  [
    /(?:what (?:daily (?:volume|capacity)|volume per day) is (?:the )?facility (?:designed|built|rated) to (?:handle|process)|how much (?:gas )?(?:is|was) (?:the )?facility (?:designed|built|rated) to (?:handle|process)(?: (?:daily|per day|each day|a day|in a day))?)/,
    'capacity',
    'what is the stated capacity of facility',
  ],
  [
    /(?:does the map show the (?:precise|exact|surveyed) (?:route|location|position) of (?:the )?facility|is the (?:map )?(?:pin|marker|route|position|location) (?:of|for) (?:the )?facility (?:on the map )?(?:exact|precise|surveyed|approximate)(?: or approximate)?)/,
    'precision',
    'how accurate is the location of facility',
  ],
  [
    /(?:can (?:i|we) (?:treat|take) (?:the )?facility (?:line|route|marker|pin|location) on the map as (?:an? )?(?:exact |precisely )?(?:surveyed route|surveyed location|exact location)|is (?:the )?facility (?:line|route|marker|pin|location) (?:on the map )?(?:exact|surveyed|precise|approximate)(?: or approximate)?)/,
    'precision',
    'how accurate is the location of facility',
  ],
  [/who operates facility/, 'operator', 'who operates facility'],
];

const ventures: readonly Idiom[] = [
  [
    /how much (?:operating cash|working capital|running capital) (?:should|do|would) (?:i|we) (?:need|budget|reserve|allow|set aside|plan) for (?:an? )?venture(?: business)?/,
    'working',
    'how much working capital do i need for venture',
  ],
  [
    /(?:for (?:an? )?venture(?: business)? what would (?:the |my )?(?:initial investment|startup capital|startup budget) be|how much (?:initial investment|startup (?:capital|money|cash)) (?:should|do|would) (?:i|we) (?:need|budget|reserve|allow|set aside|plan) for (?:an? )?venture(?: business)?)/,
    'startup',
    'initial investment for venture',
  ],
  [
    /(?:how (?:could|do|can|should) (?:i|we)|how to) (?:secure|land|win|find|get|sign) (?:my |our |the |a )?first (?:paying |paid )?(?:order|client|customer|contract|sale|service order) for (?:an? )?venture(?: business)?/,
    'customer',
    'how to find my first client for venture',
  ],
  [
    /(?:who (?:should|can|do) (?:i|we) (?:interview|talk to|ask|speak to)(?: to (?:validate|test|check) demand)? (?:before (?:i |we )?(?:opening|launching|building|starting|open|launch|build|start)|to (?:test|validate|check) demand for)|how (?:do|can|should) (?:i|we) (?:validate|test|check) (?:customer |market )?demand for) (?:an? )?venture(?: business)?/,
    'demand',
    'how do i validate demand for venture',
  ],
];

/** Resolve a unit identity from the definition itself. A different multiplier or a flow
 * rate is not the same request. No new conversion arithmetic runs in this layer. */
function gasUnits(q: string, ctx: Context, ask: Ask) {
  if (
    !/^(?:(?:for|in) gas reporting )?how many (?:mmscf|million standard cubic feet) (?:make up|are (?:there )?in|equal) (?:one|1|a) (?:bscf|billion standard cubic feet)$/.test(
      q,
    )
  )
    return;
  const r = verified(ask('What does MMSCF mean?'), 'term/mmscf');
  const term = ctx.data.glossary.find((t) => t.id === 'mmscf');
  if (
    term &&
    /one bscf.+[\d,]+ mmscf/i.test(term.definition) &&
    r?.blocks.some((b) => b.type === 'text' && b.text === term.definition)
  )
    return r;
}

export function glossary(q: string, ctx: Context, ask: Ask, left: LeftOver): Found {
  const units = gasUnits(q, ctx, ask);
  if (units) return units;
  const expanded = q.replace(
    /\b(associated|non associated) (and|from|versus|or|with) ((?:non )?associated) gas\b/g,
    '$1 gas $2 $3 gas',
  );
  // A field named after a definition is only context when the record confirms it.
  // E.g. "in a reservoir" must occur in both definitions of a contrast.
  const context = / in (?:the )?(nuprc gas table|gas distribution|a reservoir)$/.exec(expanded);
  const found = index(ctx).entry.match(
    context ? expanded.slice(0, context.index) : expanded,
    'entry',
  );
  if (!found || found.ids.length > 2 || new Set(found.ids).size !== found.ids.length) return;
  const terms = found.ids.flatMap((id) => ctx.data.glossary.find((t) => t.id === id) ?? []);
  if (terms.length !== found.ids.length) return;
  if (context) {
    const field = context[1] === 'a reservoir' ? 'reservoir' : context[1]!;
    if (
      !terms.every(
        (t) =>
          t.definition.toLowerCase().includes(field) ||
          (field === 'gas distribution' &&
            t.related?.includes('gas-distribution') &&
            /\bdistribution\b/i.test(t.definition)),
      )
    )
      return;
  }
  // Gas-specific qualifiers are meaningful. Accept only definitions tied to that domain.
  const gas = terms.every(
    (t) => /\bgas\b/i.test(t.term + ' ' + t.definition) || t.cites.some((c) => c.source === 'gas'),
  );
  const qualified = gas
    ? found.text.replace(
        /^(?:in|for) gas (?:reporting|production|data|reports|tables) | in (?:the )?gas (?:reporting|production|data|reports|tables)$/,
        '',
      )
    : found.text;
  const text = found.text.replace(
    /\b(gas|oil|production) (statistics|tables|figures|reports|data)\b/g,
    (_, field: string, group: string) =>
      terms.every((t) => (t.term + ' ' + t.definition).toLowerCase().includes(field)) ? group : _,
  );
  if (
    /\b(?:abbreviation|acronym)\b/.test(text) &&
    !found.labels.every((word, i) => {
      const term = terms[i]!;
      return (term.term + ' ' + term.definition)
        .split(/[^a-z/]+/i)
        .some(
          (name) =>
            name.toLowerCase() === word && (/[A-Z].*[A-Z]/.test(name) || term.category === 'units'),
        );
    })
  )
    return;
  // Strip framing only for the whole-phrase matches. Unused words still block the ordinary route.
  const wording = qualified
    .replace(
      /^(?:in (?:plain|ordinary|simple|everyday) (?:english|terms|words|language) |(?:can|could) you )/,
      '',
    )
    .replace(/ in (?:plain|ordinary|simple|everyday) (?:english|terms|words|language)$/, '')
    .replace(/^(?:tell me|explain|break down) what entry means$/, 'what does entry mean')
    .replace(
      /^explain the difference between entry and entry$/,
      'what is the difference between entry and entry',
    );
  const plan =
    (!namesOwner(text, left.record) ? idiom(wording, definitions, left.record) : undefined) ??
    propose(
      text,
      'actually really ordinary plain terms definition differs apart why listed separately category results figures reporting separate treated different',
      left.record,
    );
  if (!plan || (terms.length === 2 ? plan.task !== 'contrast' : plan.task !== 'meaning')) return;
  if (
    terms.length === 1 &&
    !/\b(what|meaning|define|defined|definition|explain|understand|read|describe|stand|counts|qualifies|mean)\b/.test(
      text,
    )
  )
    return;
  if (
    terms.length === 2 &&
    !/\b(same|compare|compared|unlike|identical|contrast|separate|separately|differ|different|difference|differs|apart|distinguish|distinguishes|distinction)\b/.test(
      text,
    )
  )
    return;
  if (
    /\b(why|separate|separately)\b/.test(text) &&
    !terms.some((t) => /separate/i.test(t.definition))
  )
    return;
  const title = terms.map((t) => t.term).join(' and ');
  if (!plan.stands) {
    const [term, other] = terms.map((t) => lowerFirst(t.term));
    return offered(
      ask,
      other ? `What is the difference between ${term} and ${other}?` : `What does ${term} mean?`,
      terms[0]!.definition,
      ...terms.map((t) => 'term/' + t.id),
    );
  }
  return respond(
    answerFrom(terms, terms.length === 1 ? 'define' : 'compare', ctx, {
      title,
      reading: 'Glossary definitions for ' + title + '.',
      blocks: terms.flatMap((t) => entryOf(t)),
    }),
    reading,
    ctx,
  );
}

export function facility(q: string, ctx: Context, ask: Ask, left: LeftOver): Found {
  const found = index(ctx).facility.match(q, 'facility');
  if (!found || found.ids.length !== 1) return;
  const asset = ctx.data.assets.find((a) => a.id === found.ids[0]);
  if (!asset) return;
  const text = found.text;
  if (
    /\b(?:gas|mmscfd|mmscf\/d|million standard cubic feet)\b/.test(text) &&
    asset.capacity?.unit !== 'million standard cubic feet per day'
  )
    return;
  // Gathering hubs may list a throughput distinct from that of an adjoining gas plant.
  if (
    /\b(?:processing|process)\b/.test(text) &&
    (!['refinery', 'processing'].includes(asset.layer) ||
      /\bnot of the gas plant\b/i.test(asset.capacity?.basis ?? ''))
  )
    return;
  if (/\b(?:mw|megawatts)\b/.test(text) && asset.capacity?.unit !== 'MW') return;
  if (/\b(?:route|line on the map)\b/.test(text) && asset.layer !== 'pipeline') return;
  if (
    /\b(?:daily|per day|each day|a day)\b/.test(text) &&
    !/(?:per day|a day|\/d)$/i.test(asset.capacity?.unit ?? '')
  )
    return;
  // "Which company operates" and "who operates" ask for the named operator.
  // No owner, time, second entity or named publisher is removed by this rule.
  const wording = text.replace(
    /^(?:according to (?:the )?public (?:records|data) )?(?:who|(?:which|what) (?:company|firm)) (?:runs|operates|manages|is responsible for operating) (?:the )?facility(?: according to (?:the )?public (?:records|data))?$/,
    'who operates facility',
  );
  const plan =
    (!namesOwner(text, left.record) ? idiom(wording, infrastructure, left.record) : undefined) ??
    propose(
      text,
      'its their claims claim reported says stated published actually located here process processing daily place sits situated responsible identify currently still describes describe purpose used handles carry carries' +
        (asset.layer === 'refinery' ? ' refinery crude' : ''),
      left.record,
    );
  if (!plan) return;
  const label = plan.task;
  const name = asset.name;
  if (
    /\b(owner|owns|profits|revenue|actual output|current output|produce|produced|production|throughput last)\b/.test(
      text,
    )
  )
    return;
  const entity = 'asset/' + asset.id;
  const check = (question: string, field?: string) => {
    const reply = verified(ask(question), entity);
    if (
      field &&
      !reply?.title.includes(field) &&
      !reply?.blocks.some((b) => b.type === 'text' && b.text.includes(field))
    )
      return;
    return orOffer(plan, question, reply);
  };
  if (label === 'function' || label === 'precision') {
    if (
      label === 'function' &&
      !/\b(what|handle|handles|description|purpose|role|used|carry|carries|describe|tell|which)\b/.test(
        text,
      )
    )
      return;
    if (
      label === 'precision' &&
      !/\b(exact|accurate|surveyed|precise|approximate|precision|accuracy|reliable|trust|approximation)\b/.test(
        text,
      )
    )
      return;
    if (!plan.stands)
      return label === 'function'
        ? offered(ask, `What does ${name} do?`, asset.description, entity)
        : offered(ask, `How precise is the map position of ${name}?`, asset.precisionNote, entity);
    const link = linkToRecord('asset', asset.id, ctx);
    if (!link) return;
    return respond(
      {
        kind: 'answer',
        title: name,
        reading: 'Public infrastructure record for ' + name + '.',
        query: { ...noQuery, intent: 'asset', operation: 'describe', entities: [entity] },
        blocks:
          label === 'function'
            ? [prose('What it does', asset.description)]
            : [prose('Map precision', asset.precisionNote), prose('Location', asset.geography)],
        cites: asset.evidence,
        links: [link],
      },
      reading,
      ctx,
    );
  }
  if (label === 'capacity') {
    if (
      !asset.capacity ||
      !/\b(capacity|nameplate|rating|rated|designed|design|built|size|can)\b/.test(text)
    )
      return;
    if (/\bbarrels\b/.test(text) && !asset.capacity.unit.includes('barrels')) return;
    if (/\b(claims?|company)\b/.test(text) && !/\bcompany\b/i.test(asset.capacity.basis)) return;
    const question = 'What is the capacity of ' + name + '?';
    const r = verified(ask(question), entity);
    if (
      r?.citations.some((c) => c.id === asset.capacity!.source) &&
      r.blocks.some(
        (b) =>
          b.type === 'stat' &&
          b.label === (isAhead(asset) ? 'Planned capacity' : 'Capacity') &&
          b.value === asset.capacity!.value &&
          b.unit === asset.capacity!.unit,
      )
    )
      return orOffer(plan, question, r);
  }
  if (
    label === 'operator' &&
    /\b(who|runs|operates|operator|responsible|responsibility|manages|whose|operating)\b/.test(
      text,
    ) &&
    asset.operator
  )
    return check('Who operates ' + name + '?', asset.operator);
  if (
    label === 'location' &&
    /\b(where|states?|location|locate|located|part|situated|find)\b/.test(text)
  )
    return check('What is the location of ' + name + '?', asset.geography);
  if (
    label === 'status' &&
    /\b(status|construction|operating|commissioned|running|active|idle|online|operational)\b/.test(
      text,
    )
  )
    return check('What is the status of ' + name + '?');
}

/** "Test demand" is an action, even when the word "test" also names a service route.
 * Only a closed interview question can replace a conflicting single-route lookup. */
export function interview(
  q: string,
  ctx: Context,
  ask: Ask,
  base: AskResponse,
): AskResponse | undefined {
  const found = index(ctx).venture.match(q, 'venture');
  if (!found || found.ids.length !== 1) return;
  const route = ctx.data.routes.find((r) => r.id === found.ids[0]);
  const step = route?.steps.find((s) => s.id === 'validation');
  if (!route || !step) return;
  const phrasing =
    /^(?:who (?:should|can|do) (?:i|we) (?:interview|talk to|ask|speak to)(?: to (?:validate|test|check) demand)?|what (?:should|can|do) (?:i|we) ask (customers|distributors|suppliers|contractors)) before (?:i |we )?(?:opening|launching|building|starting|open|launch|build|start) (?:an? )?venture(?: business)?$/.exec(
      found.text,
    );
  if (!phrasing || (phrasing[1] && !step.text.toLowerCase().includes(phrasing[1]))) {
    // The extra condition is not supported. Do not fall back to another business.
    if (
      base.kind === 'answer' &&
      !base.query.entities.includes('route/' + route.id) &&
      /\b(?:interview|test demand|validate demand)\b/.test(found.text)
    ) {
      return respond(
        {
          kind: 'not_covered',
          title: 'The roadmap does not cover all of those conditions',
          query: noQuery,
          reading: 'The business named in the question is ' + route.name + '.',
          blocks: [
            prose(
              'What is available',
              'The roadmap gives general guidance on testing demand. Ask about one business without extra conditions.',
            ),
          ],
        },
        reading,
        ctx,
      );
    }
    return;
  }
  const result = verified(ask('How should I validate ' + route.name + '?'), 'route/' + route.id);
  if (result?.blocks.some((b) => b.type === 'text' && b.text === step.text)) return result;
}

export function business(q: string, ctx: Context, ask: Ask, left: LeftOver, topic?: string): Found {
  const found = index(ctx).venture.match(q, 'venture');
  if (!found || found.ids.length !== 1) return;
  const route = ctx.data.routes.find((r) => r.id === found.ids[0]);
  if (!route) return;
  const text = found.text;
  const plan =
    idiom(text, ventures, left.record) ??
    propose(
      text,
      'plan allow earmark reserve budget need require required expect allocate estimate target potential secure obtain reach paying initial clients customers money naira realistically specifically approximately',
      left.record,
    );
  if (!plan) return;
  const { task } = plan;
  const working = /\b(working|running|operating|going|run)\b/.test(text);
  const startup = /\b(startup|start|setup|initial|investment|started|launch|open|set up)\b/.test(
    text,
  );
  if (
    /\b(rented|leased)\b/.test(text) &&
    !/\b(rent|rented|lease|leased)\b/i.test(JSON.stringify(route))
  )
    return;
  // Inside a question that the visitor reads, the name is written as in a sentence.
  const name = (plan.stands ? route.name : lowerFirst(route.name)) + '?';
  const check = (prompt: string) => {
    const reply = verified(ask(prompt + name), 'route/' + route.id);
    // A single budget line can mention a reserve. It must never be quoted as the
    // full capital requirement. Compare both endpoints with the selected roadmap.
    const range =
      task === 'working' ? route.workingCapital : task === 'startup' ? route.startup : undefined;
    if (
      range &&
      (reply?.query.operation !== 'range' ||
        !reply.title.includes(formatMoneyRange(range.low, range.high, 'NGN')))
    )
      return;
    const step =
      task === 'demand' ? 'validation' : task === 'customer' ? 'first-customer' : undefined;
    if (step) {
      const expected = route.steps.find((s) => s.id === step);
      if (!expected || !reply?.blocks.some((b) => b.type === 'text' && b.text === expected.text))
        return;
    }
    return orOffer(plan, prompt + name, reply);
  };
  if (
    task === 'demand' &&
    (!topic || topic === 'demand') &&
    /\b(validate|research|ask|test|talk|interview|speak|check)\b/.test(text)
  )
    return check('How should I validate ');
  if (topic) return;
  if (
    task === 'permits' &&
    /\b(licen[cs]es?|permits?|licensing|authorisations?|approvals?|paperwork)\b/.test(text)
  )
    return check('Which permits do I need for ');
  if (task === 'customer' && /\b(sale|customers?|clients?|contract|order|pay)\b/.test(text))
    return check('Who is my first customer for ');
  if (task === 'working' && working && (!startup || text.startsWith('if i start venture ')))
    return check('What is the working capital for ');
  if (task === 'startup' && startup && !working) return check('What is the startup capital for ');
  if (task === 'combined' && ((working && startup) || /\b(total|combined)\b/.test(text)))
    return check('What is the startup and working capital for ');
}

/** Who issues the service permits, and what the fee schedule charges for a truck. */
export function regulator(q: string, ctx: Context, ask: Ask, left: LeftOver): Found {
  // A combined service fee must identify the authority, category and both components.
  // Ask the fee engine for the total. It resolves the two rows and checks the currency.
  const fees =
    /^for (?:an? )?nmdpra (general|major|speciali[sz]ed)(?: category)? service permits? (?:what do the (?:application and processing|processing and application) fees (?:add up to|come to)|what is the total (?:application and processing|processing and application) fee)$/.exec(
      q,
    );
  if (fees) {
    const category = fees[1]!.replace('zed', 'sed');
    const table = ctx.data.fees.find(
      (f) => f.id === 'nmdpra-service-permits' && f.status === 'in-force',
    );
    const result = verified(
      ask('How much is a ' + category + ' NMDPRA service permit?'),
      'body/nmdpra',
    );
    if (
      table &&
      result?.citations.some((c) => c.id === table.source) &&
      result.title.toLowerCase().includes(category + ' category') &&
      result.title.includes('together')
    )
      return result;
  }
  const issuer = permitIssuer(q, ctx, ask, left);
  if (issuer && !isOffer(issuer)) return issuer;
  // The reply about a fee goes before a question about the permits that could only be offered.
  const fee = truckFee(q, ctx, ask, left);
  return fee && !isOffer(fee) ? fee : (issuer ?? fee);
}

function permitIssuer(q: string, ctx: Context, ask: Ask, left: LeftOver): Found {
  if (
    !/\b(service permits?|service licence|ogisp|mdogisp)\b/.test(q) ||
    !/\b(who|which|regulator|authority|agency)\b/.test(q)
  )
    return;
  const plan =
    idiom(
      q,
      [
        [
          /(?:if i (?:offer|provide) upstream services )?(?:which (?:body|regulator|agency|authority)|who) (?:handles|issues|grants) (?:the )?ogisp(?: permit)?/,
          'issuer',
          'which regulator gives the service permit for upstream work',
        ],
        [
          /(?:if i (?:offer|provide) (?:midstream|downstream) services )?(?:which (?:body|regulator|agency|authority)|who) (?:handles|issues|grants) (?:the )?mdogisp(?: permit)?/,
          'issuer',
          'who issues a service permit for contractors',
        ],
      ],
      left.record,
    ) ??
    propose(
      q,
      'upstream downstream midstream service services permit permits contractors suppliers contractor licence issues grants ogisp mdogisp or that body',
      left.record,
    );
  if (plan?.task !== 'issuer') return;
  const guide = ctx.data.guide.find((g) => g.id === 'pia-service-permits');
  const paragraph = guide?.paragraphs.find(
    (p) => /\bOGISP\b/.test(p.text) && /\bMDOGISP\b/.test(p.text),
  );
  const link = guide && linkToRecord('guide', guide.id, ctx);
  if (!guide || !paragraph || !link) return;
  // The exact path says who issues them in a sentence of its own, about the same two bodies.
  if (!plan.stands)
    return offered(
      ask,
      'Which regulator issues service permits?',
      'NUPRC',
      'body/nuprc',
      'body/nmdpra',
      'term/service-permit',
    );
  return respond(
    {
      kind: 'answer',
      title: guide.title,
      reading: 'Issuing authorities for petroleum service permits.',
      query: {
        ...noQuery,
        intent: 'content',
        operation: 'describe',
        entities: ['guide/' + guide.id],
      },
      blocks: [
        prose('Which regulator', guide.summary),
        prose('Permit names and scope', paragraph.text),
      ],
      cites: paragraph.cites,
      links: [link],
    },
    reading,
    ctx,
  );
}

function truckFee(q: string, ctx: Context, ask: Ask, left: LeftOver): Found {
  const service = /\b(?:calibrat(?:e|ing|ion of) (?:a |one |the )?truck|truck calibration)\b/;
  if (!service.test(q)) return;
  const plan = propose(
    q.replace(service, 'tariff'),
    'nmdpra schedule fees regulations lists statutory pay charges cost charge',
    left.record,
  );
  if (plan?.task !== 'fee') return;
  const table = ctx.data.fees.find(
    (f) => f.id.startsWith('nmdpra-fees-') && f.status === 'in-force',
  );
  const [row, other] = table?.rows.filter((r) => /^calibration of truck$/i.test(r.item)) ?? [];
  if (!table || !row || other) return;
  // The schedule has one row for a truck. The question names it as the reply does.
  const question = plan.stands
    ? row.item + ' NMDPRA fee'
    : 'What is the NMDPRA fee for the calibration of one truck?';
  const r = ask(question);
  if (r.kind === 'answer' && r.citations.some((c) => c.id === table.source))
    return orOffer(plan, question, r);
}
