import { linkAddress } from '../../../shared/links.ts';
import { reply, text, type Context } from '../../common.ts';
import type { AskResponse } from '../../contract.ts';
import { routes } from './routes.ts';
import { agencies, fees } from './agencies.ts';

const definition =
  /\b(define|definition|mean|means|meaning|what(?:'s| is| are| does)|wat is|whats|explain\w*|wetin be|stands? for|differs?|different|differences?|versus|vs|same|distinguish|activities|refining|describe|compare|convert)\b/;
const numerical =
  /\b(produc\w*|output|total|share|percent\w*|prices?|figures?|rates?|costs?|sales|volumes?|reports?|change|did|much|latest|average|monthly|trend|amount|levels?|in \d+)\b|\d/;
const termNames = (q: string) =>
  q
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

function glossary(ctx: Context): AskResponse | undefined {
  const { data, q } = ctx;
  const words = ' ' + termNames(q) + ' ';
  const terms = data.glossary.filter((entry) =>
    [entry.term, ...entry.aliases].some((alias) => words.includes(' ' + termNames(alias) + ' ')),
  );
  const bare =
    terms.length === 1 &&
    terms[0] &&
    [terms[0].term, ...terms[0].aliases].some((alias) => termNames(alias) === termNames(q));
  const unitConversion =
    /\bbscf\b/.test(q) &&
    /\bmmscf\b/.test(q) &&
    /\b(convert|how many|conversion)\b/.test(q) &&
    !/\d|produc|sales|output|sold|flar|domestic/.test(q);
  if (!definition.test(q) && !bare && !unitConversion) return;
  if (
    /\b(agency|body|who|commission|regulates?|authority|permits?|licen[cs]\w*|regulatory|nmdpra|nuprc|nnpc|business|distribution|storage|shop|equipment)\b/.test(
      q,
    )
  )
    return;
  if (numerical.test(q) && !unitConversion) return;
  if (/\bkb\s*\/\s*d\b/.test(q)) {
    const source = data.sources.find((s) => s.id === 'oil');
    if (!source?.units) return;
    return reply(ctx, {
      intent: 'glossary',
      operation: 'define',
      title: 'kb/d',
      blocks: [
        text('Unit', source.units + '. Multiply by 1,000 to convert the rate to barrels per day.'),
      ],
      sources: [source.id],
    });
  }
  if (/\brefining\b/.test(q) && /\b(?:up|mid|down)stream\b/.test(q))
    return reply(ctx, {
      intent: 'glossary',
      kind: 'not_covered',
      topic: 'undefined-term',
      entities: ['midstream'],
      title: 'Refining classification',
      blocks: [
        text(
          'Coverage',
          'The glossary covers processing under midstream but does not classify this specific refining activity. Confirm the regulatory scope with NMDPRA.',
        ),
      ],
      sources: ['nmdpra'],
    });
  const unknown = q.match(/\b(ppl|pms|fpso|bopd|oml|opl|cng)\b/)?.[1];
  if (
    unknown &&
    !terms.some((t) => t.aliases.includes(unknown)) &&
    /difference|versus|vs|same|compare/.test(q)
  ) {
    return reply(ctx, {
      intent: 'glossary',
      kind: 'not_covered',
      topic: 'undefined-term',
      title: 'Incomplete glossary comparison',
      blocks: [
        text(
          'Coverage',
          'No verified definition of ' +
            unknown.toUpperCase() +
            ' is available for this comparison.',
        ),
        ...terms.map((t) => text(t.term, t.definition)),
      ],
      sources: terms.flatMap((t) => t.cites.map((c) => c.source)),
    });
  }
  if (!terms.length) {
    if (!unknown || !/(mean|stand for|defin|what is (?:an? )?\w+[?.! ]*$)/.test(q)) return;
    return reply(ctx, {
      intent: 'glossary',
      kind: 'not_covered',
      topic: 'undefined-term',
      title: 'No verified definition',
      blocks: [
        text(
          'Coverage',
          'The glossary has no approved definition of ' +
            unknown.toUpperCase() +
            '. See the reference sources or ask about a term such as condensate.',
        ),
      ],
      links: [{ label: 'Reference sources', href: linkAddress('sources') }],
    });
  }
  const blocks = terms.map((term) => text(term.term, term.definition));
  if (/cooking gas/.test(q) && terms.some((t) => t.id === 'lpg-lng'))
    blocks.push(text('Usage', 'In the distribution roadmap, cooking gas refers to LPG.'));
  return reply(ctx, {
    intent: 'glossary',
    operation: 'define',
    title: terms.map((t) => t.term).join(' · '),
    entities: terms.map((term) => term.id),
    blocks,
    sources: terms.flatMap((term) => term.cites.map((c) => c.source)),
  });
}

/** Resolve a specific business activity before a sector or agency named as context. */
export function guidance(input: Context): AskResponse | undefined {
  const q = input.q
    .toLowerCase()
    .replace(/\b(up|mid|down)[ -]stream\b/g, '$1stream')
    .replace(/\bupstreem\b/g, 'upstream')
    .replace(/\bcondensat\b/g, 'condensate')
    .replace(/\bnupcr\b/g, 'nuprc')
    .replace(/\bdistribtion\b/g, 'distribution')
    .replace(/\bstart-up\b/g, 'startup');
  const ctx = { ...input, q };
  return fees(ctx) ?? routes(ctx) ?? glossary(ctx) ?? agencies(ctx);
}

export default { priority: 30, answer: guidance };
