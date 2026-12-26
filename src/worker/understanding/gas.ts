import type { AskResponse, Context } from '../../assistant/contract.ts';
import { noQuery, noReading, prose } from '../../assistant/respond/blocks.ts';
import { respond } from '../../assistant/respond/index.ts';

// Bind a whole gas flow to one published series. Each destination has its own
// daily rate. Neither a sale to a domestic buyer nor an export is a delivery
// to an end-use class. No generic "gas", "sales" or "demand" alias here.
const destinations: Record<string, string> = {
  'gas-to-power':
    'power plants|power stations|power generators|power generation|electricity generation|(?:the )?power sector|(?:the )?electricity sector|power generation plants|power generating plants|generating stations',
  'gas-to-industry':
    'gas based industries|gas based industrial users|industrial users|industrial customers|(?:the )?industry|(?:the )?industrial sector',
  'gas-to-commercial':
    'commercial users|commercial customers|commercial consumers|(?:the )?commercial sector',
};

const gas = '(?:natural )?gas';
const sold = '(?:was |is |were )?sold|did (?:we|nigeria|producers) sell';
const flows: Record<string, string> = {
  gas: '(?:gross )?(?:natural )?gas (?:was produced|did (?:we|nigeria) produce|produced|production|output)|gross production of natural gas|did (?:we|nigeria) produce in (?:natural )?gas|gas came (?:out of|from) (?:nigerian|the country s) (?:fields|wells)',
  'gas-associated':
    '(?:associated (?:natural )?gas|ag) (?:was produced|did (?:we|nigeria) (?:produce|get)|production|output|produced|came (?:out of|from) (?:nigerian |the )?(?:wells|fields))|gas (?:produced|came up|came out) (?:(?:along )?with|alongside) (?:the )?crude oil',
  'gas-nonassociated':
    '(?:(?:non ?associated (?:natural )?gas|nag) (?:was produced|did (?:we|nigeria) (?:produce|get)|production|output|produced|came (?:out of|from) (?:nigerian |the )?(?:wells|fields)))',
  'gas-flared':
    gas +
    ' (?:(?:was |is |were )?(?:flared|burn(?:ed|t) off)|did (?:we|nigeria) (?:flare|burn off)|flaring(?: volume)?)|(?:volume of )?flared natural gas',
  'gas-utilised':
    gas +
    ' (?:(?:was |is |were )?utili[sz]ed|did (?:we|nigeria) utili[sz]e|utili[sz]ation|was put to use)',
  'gas-field-use':
    gas +
    ' (?:(?:was |is )?used (?:in the field|(?:in|for) (?:their |its )?(?:own )?field operations|on site by producers)|(?:for |recorded as )?field use|did producers use (?:in the field|(?:for|in) their own operations)|went into (?:the )?producers own operations)|field use of natural gas',
  'gas-shrinkage':
    gas +
    ' (?:(?:(?:was )?(?:lost to|recorded as|reported as|classified as)|did (?:we|nigeria) lose to) shrinkage|shrinkage)|shrinkage of natural gas',
  domestic:
    gas +
    ' (?:' +
    sold +
    ') (?:locally|domestically|at home|in nigeria|on the domestic market|to (?:local|domestic|nigerian) (?:customers|buyers)|to (?:customers|buyers) in nigeria)|(?:domestic|local) (?:natural )?gas sales|gas sales (?:at home|in nigeria|on the domestic market|to (?:local|domestic|nigerian) buyers)',
  'gas-exports':
    gas +
    ' (?:(?:' +
    sold +
    ') (?:for export|abroad|overseas|to foreign buyers)|(?:was |is )?exported|did (?:we|nigeria) export|exports|export sales)|(?:export sales of|exported) (?:natural )?gas',
  'gas-supply':
    'wholesale (?:natural )?gas supply|wholesale supply of (?:natural )?gas|(?:total )?natural gas (?:was supplied|supply)|natural gas supplied nationwide',
  'gas-flared-share':
    '(?:fraction|share|percentage|percent|proportion) of (?:the )?(?:gross |total )?(?:gas production|gas (?:we )?produced(?: in nigeria)?|gas output|gas) (?:that )?(?:(?:was |is )?flared|did (?:we|nigeria) flare)',
  'gas-utilised-share':
    '(?:fraction|share|percentage|percent|proportion) of (?:the )?(?:gross |total )?(?:gas production|gas (?:we )?produced(?: in nigeria)?|gas output|gas) (?:that )?(?:(?:was |is )?utili[sz]ed|did (?:we|nigeria) utili[sz]e)',
  'domestic-share':
    '(?:fraction|share|percentage|percent|proportion) of (?:the )?(?:gross |total )?(?:gas production|gas (?:we )?produced(?: in nigeria)?|gas output|gas) (?:that )?(?:was |is )?sold (?:locally|domestically|in nigeria)',
};

for (const [id, recipient] of Object.entries(destinations)) {
  const group = '(?:' + recipient + ')';
  flows[id] = [
    gas +
      ' (?:(?:(?:was |is )?(?:sent|delivered|supplied)|went|going|flowed|did (?:we|nigeria) (?:send|supply|deliver)|deliveries|delivery|supply) )?(?:to|for) ' +
      group,
    gas + ' (?:supply )?(?:did|do) ' + group + ' (?:get|receive|take)',
    gas + ' volume (?:delivered|supplied|sent) to ' + group,
    'did ' + group + ' (?:get|receive) in gas',
    gas + ' received by ' + group,
    gas + ' (?:figure|rate|numbers) for ' + group,
    gas + ' (?:a|per|each) day (?:went|was supplied|was delivered) to ' + group,
    '(?:supply|deliveries|delivery) of ' + gas + ' to ' + group,
  ].join('|');
}

// Prefer the longest phrase (e.g. the share of gas flared over gas flared).
// A second object stays in the sentence, where the full-clause check rejects it.
const patterns = Object.entries(flows).map(([id, form]) => ({
  id,
  re: new RegExp('\\b(?:' + form + ')\\b'),
}));
export function gasFlow(text: string) {
  if (!/\b(?:gas|ag|nag)\b/.test(text)) return;
  let best: { id: string; phrase: string; at: number } | undefined;
  for (const { id, re } of patterns) {
    const hit = re.exec(text);
    if (!hit || (best && best.phrase.length > hit[0].length)) continue;
    if (best && best.phrase.length === hit[0].length && best.id !== id) return;
    best = { id, phrase: hit[0], at: hit.index };
  }
  if (!best) return;
  return {
    ids: [best.id],
    labels: [best.phrase],
    text: text.slice(0, best.at) + 'metric' + text.slice(best.at + best.phrase.length),
  };
}

// Never use the flaring total for unburnt releases, or the field-use
// aggregate for just one practice. Cite the actual catalogue limitation.

export function detailGap(q: string, ctx: Context) {
  if (
    !/\bgas\b/.test(q) ||
    !/\b(?:how much|how many|volume|amount|quantity|mmscf|bscf|figures?)\b/.test(q)
  )
    return;
  const vent = /\bvent(?:ed|ing)?\b/.test(q);
  const part = /\b(?:re ?inject(?:ion|ed)?|gas lift|as fuel for field operations)\b/.test(q);
  if (vent === part) return;
  const record = ctx.data.glossary.find((g) => g.id === (vent ? 'gas-venting' : 'field-use'));
  const evidence = vent ? record?.example : record?.definition;
  if (
    !record ||
    !evidence ||
    !record.cites.length ||
    !(vent ? /no column/i : /does not split/i).test(evidence)
  )
    return;
  const title = vent
    ? 'The monthly gas table has no separate venting figure'
    : 'Monthly field use is reported as one total';
  return respond(
    {
      kind: 'not_covered',
      title,
      reading: title + '.',
      query: noQuery,
      blocks: [prose('What the source covers', evidence)],
      cites: record.cites,
    },
    noReading,
    ctx,
  );
}

// Only complete, non-numerical explanations can resolve to a glossary entry.
// The definition, example and citations are read from the active snapshot.
const explanations: readonly [RegExp, string][] = [
  [
    /^what (?:exactly )?(?:does|did) nuprc (?:include|count|classify) (?:as|in|under|when it (?:says|talks about)) (?:the )?gas utili[sz]ation$/,
    'gas utilisation',
  ],
  [
    /^(?:in (?:crude )?oil production )?(?:what is (?:a )?gas lift(?: and how does it (?:work|help (?:the )?oil (?:rise|come up)))?|how does gas lift work)$/,
    'gas lift',
  ],
  [
    /^what is (?:a |the )?city gate (?:in|for) (?:the )?(?:natural )?gas (?:distribution|industry|supply)(?: business| network)?$/,
    'city gate',
  ],
  [
    /^how (?:do i|can i|does one|do we|can we) (?:convert|turn|change) (?:a |the )?(?:monthly )?mmscf(?: number| volume| figure| total)? (?:to|into) bscf(?: per day| a day|\/d)$/,
    'MMSCF',
  ],
];
export function gasExplanation(q: string, ask: (s: string) => AskResponse) {
  const kind =
    /^(?:when (?:a|the) (?:report|table) (?:says|lists) (nag|ag) what (?:kind|type) of gas is that|what (?:kind|type) of gas is (ag|nag)|what does (ag|nag) (?:mean|stand for) in (?:a |the )?gas (?:table|report))$/.exec(
      q,
    );
  if (kind) {
    const term =
      (kind[1] ?? kind[2] ?? kind[3]) === 'nag' ? 'non-associated gas' : 'associated gas';
    const r = ask('What is ' + term + '?');
    if (
      r.kind === 'answer' &&
      r.query.entities.includes('term/' + term.replace(' ', '-')) &&
      r.citations.length
    )
      return r;
  }
  for (const [frame, name] of explanations) {
    if (!frame.test(q)) continue;
    const r = ask('What is ' + name + '?');
    if (
      r.kind === 'answer' &&
      r.query.intent === 'glossary' &&
      r.citations.length &&
      r.title.toLowerCase().startsWith(name.toLowerCase())
    )
      return r;
  }
}
