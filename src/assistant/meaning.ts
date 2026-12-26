// Non-numeric questions can name the intended service or term by its use.
// A match must exhaust the phrase. An overlapping name never wins by record order.
import type { AskResponse, Context } from './contract.ts';
import { answerFrom, entryOf } from './intents/glossary/entry.ts';
import { respond } from './respond/index.ts';
import { noQuery, noReading, prose } from './respond/blocks.ts';
type Ask = (text: string) => AskResponse;

const simplify = (s: string) =>
  s
    .toLowerCase()
    .replace(/[’']s\b/g, '')
    .replace(/[-‑–—,]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const routeAliases: Record<string, RegExp> = {
  'inspection-and-calibration':
    /^(?:(?:petroleum|oilfield|fuel|tank|petroleum equipment) )?(?:inspection and )?calibration(?: (?:service|services|firm|business|company))?(?: for (?:petroleum|oilfield|oil and gas) equipment)?$/,
  'lubricants-distribution':
    /^(?:engine oil|motor oil|lube oil|lubricants?) (?:distribut(?:or|ion|orship)|wholesaler|dealer|shop|sales)(?: business)?$/,
  'petroleum-haulage':
    /^(?:(?:diesel|petrol|fuel|petroleum|petroleum product) (?:transport|transportation|tanker|delivery|haulage|trucking)|(?:haul|move|transport|deliver|carry|truck)(?:ing)? (?:diesel|petrol|fuel|petroleum products)(?: from (?:a |the )?depot)?)(?: business)?$/,
  'gas-logistics-software':
    /^(?:gas (?:dispatch|delivery|logistics|fleet) (?:app|platform|software)|(?:app|software) for (?:gas|lpg) (?:delivery|dispatch|logistics))$/,
  'oilfield-equipment-maintenance':
    /^(?:oilfield|oil field) (?:equipment )?(?:repairs?|servicing|maintenance)(?: business| services)?$/,
};
function business(name: string, ctx: Context) {
  const n = name
    .replace(/^(?:as )?(?:a |an |the |my |our )?(?:new |small )?/, '')
    .replace(/ business$/, '');
  const matches = ctx.data.routes.filter(
    (r) =>
      [r.name, ...r.aliases].some((a) => simplify(a) === n || simplify(a) === n + ' business') ||
      routeAliases[r.id]?.test(n),
  );
  return matches.length === 1 ? matches[0] : undefined;
}

const tasks = [
  [
    'customers',
    'Who are the customers for ',
    /^(?:who (?:should|can|could|would) (?:i|we) (?:target|approach|sell to|talk to)(?: as (?:repeat |potential )?(?:clients|customers|buyers))?|who (?:would|will|might|could) (?:pay for (?:this|it|the service)|hire (?:me|us)|buy (?:this|it)|need (?:this|it))|who (?:are|would be|might be) (?:(?:my|our|the) )?(?:best |likely |paying |target |potential |repeat )?(?:clients?|buyers?|customers?)|which (?:buyers|clients|customers) should (?:i|we) target)$/,
  ],
  [
    'validation',
    'How do I validate demand for ',
    /^(?:how (?:can|do|should|could|would) (?:i|we) (?:check|test|validate|prove|assess|gauge|establish) (?:the business|the market|(?:market |local |customer )?demand|(?:whether|if) (?:there is enough (?:business|work|demand)|(?:anyone|customers|people|buyers) (?:will|would) pay))|what should (?:i|we) check before (?:starting|launching))$/,
  ],
  [
    'first-customer',
    'Who is my first customer for ',
    /^(?:how (?:can|do|should|could) (?:i|we) (?:get|land|sign|win|secure|approach|find) (?:my |our |the |a )?first (?:paying |paid )?(?:contract|customer|client|sale|job|order|service order)|how (?:do|can) (?:i|we) (?:turn a pilot into a sale|win business))$/,
  ],
] as const;

function roadmap(text: string, ctx: Context, ask: Ask) {
  if (
    !/\b(?:customers?|clients?|buyers?|target|pay|hire|sell|first|validate|demand|check|market|test|buy|approach|launching|gauge)\b/.test(
      text,
    )
  )
    return;
  let q = text.replace(/^(?:(?:please|kindly) )?/, '');
  const cut =
    /^(?:(?:i|we) (?:want|plan|hope|intend) to (?:start |open |launch |run |set up )?|(?:i am|we are|our team is) (?:starting|setting up|launching|running|opening|building) |(?:as|for) )(.+?) (who |which |how |what should )(.+)$/.exec(
      q,
    );
  const name = cut?.[1];
  if (cut) q = cut[2]! + cut[3]!;
  // Purchases are relevant only when the named route agrees with the asset.
  const before =
    / before (?:i |we )?(?:buying|buy|rent|renting|lease|leasing) (?:a |the )?(?:tanker|truck)$/.exec(
      q,
    );
  if (before) q = q.slice(0, before.index);
  const frames = name
    ? [[q, name]]
    : Array.from(q.matchAll(/ (?:for|in|as|with) /g), (m) => [
        q.slice(0, m.index),
        q.slice(m.index + m[0].length),
      ]);
  for (const [action, noun] of frames) {
    if (!action || !noun) continue;
    const step = tasks.find(([, , pattern]) => pattern.test(action));
    if (!step) continue;
    const route = business(noun, ctx);
    if (!route || (before && route.id !== 'petroleum-haulage')) continue;
    const record = route.steps.find((s) => s.id === step[0]);
    if (!record) continue;
    const a = ask(step[1] + route.name + '?');
    if (
      a.kind === 'answer' &&
      a.query.intent === 'route' &&
      a.query.entities.join() === 'route/' + route.id &&
      a.citations.length &&
      a.blocks.some((b) => b.type === 'text' && b.text === record.text)
    )
      return a;
  }
}

// Definitions resolve to the actual cited entries, even when the wording
// describes a process without naming the formal term.
const concepts: readonly [RegExp, string][] = [
  [
    /^(?:(?:when|if) (?:the |an? )?(?:engineers?|operators?|producers?|they) (?:say|report) (?:they )?(?:vented|vent) (?:the )?gas (?:did|do) they burn it|(?:does|did) (?:venting|gas venting) (?:involve|mean) burning (?:it|gas)|is (?:vented gas|gas vented) (?:burnt|burned|flared))$/,
    'gas-venting',
  ],
  [
    /^(?:what (?:are|is)|explain|define) (?:the )?(?:ngls?|natural gas liquids)(?: (?:and )?(?:give |include |with |name |list )(?:me )?(?:two |some |a few )?examples)?$/,
    'natural-gas-liquids',
  ],
  [
    /^(?:what is|explain|define) (?:small scale lng|ss lng)(?: and how (?:does|can) it (?:supply|reach|serve) (?:a |the )?(?:factory|plant|customer|buyer) (?:off the gas grid|without a pipeline|off grid))?$/,
    'small-scale-lng',
  ],
  [
    /^(?:(?:can|may) (?:a |an |the )?(?:upstream |gas |oil )?(?:producer|operator|company) (?:claim|deduct|write off) (?:a |its |the )?(?:pia )?(?:section 104 )?(?:flaring|gas flaring|flare) (?:penalty|fine)(?: against tax| for tax purposes| as a cost)?|(?:are|is) (?:section 104 )?(?:flaring|flare) (?:penalties|fines?) (?:tax deductible|deductible))$/,
    'flare-penalty',
  ],
  [
    /^(?:what is|give me) (?:the )?(?:normal )?(?:maximum )?(?:duration|term|length) of (?:an? )?(?:deep offshore |shallow water |onshore |frontier )?(?:petroleum prospecting licen[cs]e|ppl)(?: including (?:the |an )?(?:optional period|second period|extension))?$/,
    'petroleum-prospecting-licence',
  ],

  [
    /^(?:(?:a |the )?(?:haulier|carrier|operator|distributor|supplier) (?:offered to |will |can |wants to )?(?:move|deliver|transport|ship) (?:cng|lng|gas|fuel) (?:by|via|using) (?:a )?virtual pipeline (?:what does (?:that|this|it) mean|what is that)|how do virtual pipelines work)$/,
    'virtual-pipeline',
  ],
  [
    /^(?:what|which) (?:share|percentage|fraction|proportion) of (?:the )?wholesale price of (?:petroleum products|natural gas)(?: sold (?:in nigeria|here))? (?:goes|is paid|is allocated) to (?:the )?(?:mdgif|gas infrastructure fund)$/,
    'mdgif',
  ],
  [
    /^(?:which regulator|who) (?:works out|sets|determines|calculates) (?:domestic )?gas (?:needs|demand|requirements)(?: for strategic sectors)? and (?:which|who|which regulator) (?:shares|allocates|apportions|sets|assigns|distributes) (?:the )?(?:domestic gas delivery )?obligation(?: (?:to|among|between) (?:leaseholders|producers|lease holders))?$/,
    'domestic-gas-delivery-obligation',
  ],
  [
    /^(?:in (?:an?|the) oil well )?how does gas lift (?:help )?(?:get|bring|move|push) (?:more )?oil (?:up|to (?:the )?surface)$/,
    'gas-lift',
  ],

  [
    /^(?:what (?:counts|goes|is included) (?:as|towards?|into|under|in) (?:gas utili[sz]ation|utili[sz]ed gas)|what (?:does|did) nuprc (?:count|include|classify|record) (?:towards?|as|under|in) (?:gas utili[sz]ation|utili[sz]ed gas)|what makes up (?:the )?(?:gas utili[sz]ation|utili[sz]ed gas)(?: figure| total)?)$/,
    'gas-utilisation',
  ],
  [
    /^(?:how does gas lift (?:work|help(?: (?:the )?oil (?:rise|flow|come up|reach the surface)(?: (?:a |the )?well)?)?|bring oil (?:to the surface|up))|why (?:is gas lift used|do (?:operators|producers) use gas lift)|what (?:is|does) gas lift (?:do|used for))$/,
    'gas-lift',
  ],
  [
    /^(?:why (?:is (?:produced |natural )?gas (?:sometimes )?(?:pumped|put|sent|injected) back (?:into|underground in) (?:a|the) reservoir|do (?:operators|producers|companies|they|oil companies) (?:reinject|re inject|pump|inject|send) (?:produced |natural )?gas(?: back)?(?: (?:into|down) (?:the |a )?(?:reservoir|well|ground))?)|what is (?:the )?(?:point|purpose) of (?:gas reinjection|reinjecting gas))$/,
    'gas-reinjection',
  ],
  [
    /^(?:is |are )?(?:lng|liquefied natural gas) (?:and |the same (?:thing |fuel )?as )?(?:the )?(?:lpg|cooking gas)(?: (?:used )?in (?:a |my |the )?(?:kitchen |gas )?cylinder)?(?: the same(?: thing| fuel)?)?$/,
    'lpg-lng',
  ],
  [
    /^(?:what (?:is|does) (?:the )?difference between (?:liquefied natural gas|lng|lpg|cooking gas) and (?:liquefied natural gas|lng|lpg|cooking gas)|how (?:is|does) (?:lng|lpg) differ(?:ent)? from (?:lng|lpg))$/,
    'lpg-lng',
  ],
];
const definitionFrames = [
  /^(?:what (?:exactly )?does|how is) (?:the )?(.+?) (?:mean|defined|used) in (?:the )?(?:national |monthly )?(?:gas balance|oil balance|gas tables?|production reports?)$/,

  /^(?:in (?:plain|simple|everyday) (?:english|terms|words) |in (?:the )?(?:production|gas|oil|petroleum|oil and gas) (?:industry|reports?|sector|tables?) )?(?:explain|define|describe|break down|what is meant by|what is|how (?:do|should) (?:i|we) (?:read|interpret|understand)) (?:an? |the )?(.+?)(?: (?:line|column|entry|term|row))?(?: in (?:the )?(?:monthly )?(?:production|petroleum|gas|oil|oil and gas) (?:table|report|data|sector|industry)| in (?:simple|plain|everyday) (?:language|terms|words|english)| for me| telling (?:us|me))?$/,
  /^(?:in (?:the )?(?:monthly )?(?:production|gas|oil|petroleum) (?:industry|reports?|tables?) )?(?:what (?:does|do)|when (?:they|we|people) say) (?:the (?:term )?)?(.+?) (?:refer to|tell (?:us|me)|represent|measure|stand for|mean|indicate|describe|what (?:is that|does that mean))(?: in (?:the )?(?:monthly )?(?:petroleum|oil|gas|production|oil and gas) (?:data|reports?|industry|tables?|sector)| in (?:plain|simple) english)?$/,
  /^(?:in (?:the )?(?:gas|production|oil) reports? )?what is (?:the )?(.+?) telling (?:us|me)$/,
];
export function interpretation(raw: string, base: AskResponse, ctx: Context, ask: Ask) {
  if (raw.length > 420) return;
  const q = simplify(
    raw
      .replace(/\b(what|who|how|where)['’]s /i, '$1 is ')
      .replace(/\b(i)['’]m /i, 'i am ')
      .replace(/\bi['’]d /i, 'i would ')
      .replace(/\bwe['’]re /i, 'we are ')
      .replace(/[?.!]+$/, '')
      .replace(/[.?]\s+(?=who|which|how|what|can|is|give|list|name)/i, ' '),
  ).replace(/^(?:please |kindly )?(?:(?:can|could|would) you (?:please )?)?/, '');
  if (
    !q ||
    /[^a-z0-9 ]/.test(q) ||
    /\b(?:never|but|ignore|except|instead|not|excluding|unless|without|secret|restricted|private|confidential)\b/.test(
      q,
    )
  )
    return;
  const policy = licensing(q, ctx, ask);
  if (policy) return policy;
  const r = roadmap(q, ctx, ask);
  if (r) return r;
  let id = concepts.find(([re]) => re.test(q))?.[1];
  if (!id && base.kind !== 'not_covered' && base.query.intent !== 'glossary') return;
  if (!id) {
    for (const frame of definitionFrames) {
      const label = frame.exec(q)?.[1];
      if (!label) continue;
      const terms = ctx.data.glossary.filter((t) =>
        [t.term, ...t.aliases].some((n) => simplify(n) === label),
      );
      if (terms.length === 1) {
        id = terms[0]!.id;
        break;
      }
    }
  }
  if (id) {
    const term = ctx.data.glossary.find((t) => t.id === id);
    if (
      !term?.cites.length ||
      (base.kind === 'answer' && base.query.entities.join() === 'term/' + term.id)
    )
      return;
    return respond(
      answerFrom([term], 'define', ctx, {
        title: term.term,
        reading: term.term + ' in the public glossary.',
        blocks: entryOf(term, 'Definition'),
      }),
      noReading,
      ctx,
    );
  }
  const capacity =
    /^(?:what is|give me) (?:the )?(?:design size|design capacity|nameplate capacity|planned capacity) of (?:the )?(.+?) in barrels (?:a|per) day$/.exec(
      q,
    );
  if (capacity) {
    const matches = ctx.data.assets.filter((a) =>
      [a.name, ...a.aliases].some((n) => simplify(n) === capacity[1]),
    );
    if (matches.length === 1) {
      const a = ask('What is the capacity of ' + matches[0]!.name + '?');
      if (
        a.kind === 'answer' &&
        a.citations.length &&
        a.query.entities.join() === 'asset/' + matches[0]!.id &&
        /\bbarrels (a|per) day\b/i.test(a.title) &&
        (!q.includes('planned') || a.title.includes('planned'))
      )
        return a;
    }
  }
  const asset =
    /^(?:(?:after leaving nigeria )?(?:what|which) (?:states(?: and (?:the )?(?:fct|territory))?|countries|places) (?:does|do) (?:the )?(.+?) (?:pass through|connect|serve|cross|run through)|where (?:does|did) (?:the )?(.+?) (?:start and end|run|go))$/.exec(
      q,
    );
  if (asset) {
    const label = asset[1] ?? asset[2];
    const matches = ctx.data.assets.filter((a) =>
      [a.name, ...a.aliases].some((n) => simplify(n) === label),
    );
    if (matches.length !== 1) return;
    const item = matches[0]!;
    if (!/pipeline/i.test(item.name)) return;
    const a = ask('Where is ' + item.name + '?');
    if (
      a.kind === 'answer' &&
      a.query.entities.join() === 'asset/' + item.id &&
      a.citations.length &&
      a.query.operation === 'locate' &&
      (!q.includes('countries') || item.id === 'west-african-gas-pipeline')
    )
      return a;
  }
}

// Distinguish granting a licence from transferring it and from permission
// to construct. Check that the cited passage actually covers that stage.
function licensing(q: string, ctx: Context, ask: Ask) {
  if (!/\b(?:licences?|licenses?|bid round|ppl|lte)\b/.test(q)) return;
  if (
    /^(?:under (?:the )?pia )?(?:who|which (?:body|authority|minister|regulator)) (?:issues|grants|awards|approves) (?:a |the )?(?:petroleum prospecting licen[cs]e|ppl)(?: under (?:the )?(?:pia|petroleum industry act))?(?: and (?:on whose recommendation|whose recommendation is (?:needed|required)|who recommends it))?$/.test(
      q,
    )
  ) {
    const a = ask('Who issues a petroleum prospecting licence?');
    if (
      a.kind === 'answer' &&
      a.query.entities.includes('guide/pia-minister') &&
      a.citations.some((c) => c.id === 'pia-2021')
    )
      return a;
  }
  if (
    /^(?:after (?:a |the )?bid round )?how long (?:does|has) the minister (?:get|have) to (?:decide|approve|rule on) (?:an? |the )?(?:licen[cs]e|lease) application(?: after (?:a |the )?bid round)?(?: and what happens if (?:the commission hears nothing|there is no (?:decision|reply)))?$/.test(
      q,
    ) &&
    q.includes('bid round')
  ) {
    const record = ctx.data.guide.find((g) => g.id === 'pia-minister');
    const p = record?.paragraphs.find((p) => p.text.includes('after a bid round'));
    if (record && p?.cites.length)
      return respond(
        {
          kind: 'answer',
          title: record.title,
          reading: 'Decision on a licence or lease after a bid round.',
          query: {
            ...noQuery,
            intent: 'content',
            operation: 'describe',
            entities: ['guide/' + record.id],
          },
          blocks: [prose('Decision deadline', p.text)],
          cites: p.cites,
          links: [{ label: record.title, to: 'guide/' + record.id }],
        },
        noReading,
        ctx,
      );
  }
  const build =
    /^(?:(?:i am|we are) (?:setting up|starting|opening) (?:a |an )?(?:petrol|filling|fuel) station |(?:for|at) (?:a |an )?(?:petrol|filling|fuel) station )(?:can (?:i|we) (?:start )?(?:build|building|construction) (?:with|after|once (?:i|we) have) (?:a |the )?(?:licen[cs]e to establish|lte)(?: or do (?:i|we) need another licen[cs]e first)?|(?:is|will) (?:an? |the )?(?:licen[cs]e to establish|lte) (?:be )?enough to (?:build|start construction))$/.test(
      q,
    );
  const retail =
    /^(?:(?:i would|we would) like|i want|we want|i plan) to (?:sell|distribute) (?:packaged )?(?:motor oil|engine oil|lubricants) (?:at retail|in a shop) (?:what|which) (?:nmdpra )?(?:sales )?licen[cs]e (?:do i|do we|will i|will we) need$/.test(
      q,
    );
  if (build || retail) {
    const id = build ? 'filling-station' : 'lubricants-distribution';
    const name = ctx.data.routes.find((r) => r.id === id)?.name;
    if (!name) return;
    const a = ask('Which permits do I need for ' + name + '?');
    if (
      a.kind === 'answer' &&
      a.query.entities.join() === 'route/' + id &&
      a.citations.length &&
      a.blocks.some(
        (b) =>
          b.type === 'text' && (build ? /licence to construct/i : /retailer classes/i).test(b.text),
      )
    )
      return a;
  }
}
