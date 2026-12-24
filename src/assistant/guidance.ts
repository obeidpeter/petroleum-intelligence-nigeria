// A fallback may find the right paragraph but miss what the reader asked. Resolve only
// unambiguous requests whose entire wording belongs to one of these subjects. Keep the
// original response for additional constraints, dates, places, negation or a second request.
import { formatMoneyRange } from '../shared/format.ts';
import type { AskResponse, Context } from './contract.ts';
import { answerFrom, entryOf } from './intents/glossary/entry.ts';
import { noQuery, prose } from './respond/blocks.ts';
import { respond } from './respond/index.ts';
import { linkToRecord } from './respond/links.ts';

type Ask = (q: string) => AskResponse;
const reading = { corrections: [], notUsed: [] };
const ordinary =
  /^(a|an|the|my|our|me|i|we|please|in|for|under|to|on|of|is|are|how|what|does|do|much|can|should|must|which|its|s|by|from|it|as|at)$/;

// A proper name outside the list must never disappear in a rewrite.
const limitedTo = (q: string, recognised: RegExp) =>
  q.split(' ').every((word) => ordinary.test(word) || recognised.test(word));

// Keep the full structured answer, including caveats and schedule references. Decline
// the rewrite if the underlying intent returned anything other than the requested record.
function verified(ask: Ask, question: string, id: string): AskResponse | undefined {
  const response = ask(question);
  if (
    response.kind === 'answer' &&
    (response.query.entities.includes(id) || response.citations.some((c) => c.id === id))
  )
    return response;
}

function definition(q: string, ctx: Context): AskResponse | undefined {
  const match =
    /^(?:what (?:exactly is|is exactly|counts as|qualifies as)|define|explain) (?:an? |the )?(.+)$/.exec(
      q,
    );
  if (!match) return;
  const [, name, body] =
    /^(.+?)(?: (?:in|on|according to) (?:the )?(nuprc|nmdpra) (?:reports?|lists?|tables?))?$/.exec(
      match[1]!,
    ) ?? [];
  if (!name) return;
  const [term, other] = ctx.data.glossary.filter((t) =>
    [t.term, ...t.aliases].some((value) => value.toLowerCase() === name),
  );
  if (!term || other) return;
  if (
    body &&
    !term.cites.some((c) =>
      ctx.data.sources.some((s) => s.id === c.source && s.publisherId === body),
    )
  )
    return;
  return respond(
    answerFrom([term], 'define', ctx, {
      title: term.term,
      reading: term.term + ', glossary term.',
      blocks: entryOf(term),
    }),
    reading,
    ctx,
  );
}

function serviceRegulator(q: string) {
  const upstream = /\b(nuprc|ogisp)\b/.test(q);
  const downstream = /\b(nmdpra|mdogisp)\b/.test(q);
  if (upstream !== downstream) return upstream ? 'nuprc' : 'nmdpra';
}

// Service permits expire on individual anniversaries. An ordinary licence deadline
// or a duration alone does not answer a question about applying for renewal.
function renewal(q: string, ctx: Context): AskResponse | undefined {
  if (
    !/\brenew(?:al|ing)?\b/.test(q) ||
    !/\b(when|deadline|date|due|early|before|advance)\b/.test(q) ||
    !/\b(service permits?|mdogisp|ogisp)\b/.test(q) ||
    !limitedTo(
      q,
      /^(nuprc|nmdpra|ogisp|mdogisp|service|permits?|renew|renewal|renewing|when|apply|application|submit|need|early|advance|far|due|date|deadline|before|expiry|expires|days|many)$/,
    )
  )
    return;
  const body = serviceRegulator(q);
  if (!body) return;
  const event = ctx.data.calendar.find((e) => e.id === body + '-service-permit-renewal');
  if (!event?.rule) return;
  const link = linkToRecord('event', event.id, ctx);
  if (!link) return;
  return respond(
    {
      kind: 'answer',
      title: event.title,
      reading: event.title + '.',
      query: {
        ...noQuery,
        intent: 'content',
        operation: 'describe',
        entities: ['event/' + event.id],
      },
      blocks: [
        prose(
          event.certainty === 'confirmed'
            ? 'When to apply'
            : 'When to apply (confirm with the regulator)',
          event.rule,
        ),
        prose('What the documents say', event.text),
      ],
      cites: event.cites,
      links: [link],
    },
    reading,
    ctx,
  );
}

function routeName(q: string, route: Context['data']['routes'][number]) {
  return [route.name, ...route.aliases]
    .map((s) => s.toLowerCase().replaceAll(', ', ' '))
    .sort((a, b) => b.length - a.length)
    .find((s) => (' ' + q + ' ').includes(' ' + s + ' '));
}

// Ask the route's own calculator for both components. Keep its assumptions and
// unresolved costs, and only promote a combined range that the table actually shows.
function combinedCapital(q: string, ctx: Context, ask: Ask) {
  if (!/\bworking capital\b/.test(q) || !/\b(start|set)[ -]?up\b/.test(q)) return;
  const words = q.replace(/\b(start|set)[ -]?up\b/g, 'startup');
  for (const route of ctx.data.routes) {
    const name = routeName(words, route);
    if (
      !name ||
      !limitedTo(
        words.replace(name, 'route'),
        /^(route|working|capital|startup|combined|total|together|and|plus|\+|with|including|both|costs?|estimate[sd]?|planning|budget|range|amount|allowance|naira|need|needed|required|business)$/,
      )
    )
      continue;
    const result = verified(
      ask,
      'What is the total startup cost and working capital for ' + route.name + '?',
      'route/' + route.id,
    );
    if (result?.query.intent !== 'route') return;
    const { startup, workingCapital } = route;
    if (!startup || !workingCapital) return result;
    const low = startup.low + workingCapital.low;
    const high = startup.high + workingCapital.high;
    if (
      result.blocks.some(
        (b) => b.type === 'table' && b.rows.some((row) => row[1] === low && row[2] === high),
      )
    )
      return {
        ...result,
        title: route.name + ' — estimated combined cost of ' + formatMoneyRange(low, high, 'NGN'),
      };
  }
}

// Read the full permit entry when a choice is unresolved. A sentence selected
// from just one edition of a guide can otherwise look like a recommendation.
function permitChoice(q: string, ctx: Context): AskResponse | undefined {
  const licence = /\blicen[cs]e\b/.test(q);
  // A price query needs the full fee table rather than the licence description.
  if (licence && /\b(much|pay|costs?|fees?|price|charges?)\b/.test(q)) return;
  if (!licence && !/\b(categor(?:y|ies)|major|speciali[sz]ed)\b/.test(q)) return;
  if (licence) {
    q = q.replace(/\bdistribut(?:e|ing) (lubricants?|engine oil)\b/, 'lubricants distribution');
    if (!/\bdistribut(ion|or)\b/.test(q)) return;
  }
  for (const route of ctx.data.routes) {
    const choice = route.choices?.find(
      (c) => c.id === (licence ? 'licence-class' : 'permit-category'),
    );
    if (!choice?.help) continue;
    const name = routeName(q, route);
    if (!name) continue;
    const permit = route.permits.find((p) =>
      licence ? p.main && !p.optional : p.id === 'service-permit',
    );
    if (
      !permit ||
      (!licence && !/\b(category|permit|major or speciali[sz]ed|speciali[sz]ed or major)\b/.test(q))
    )
      return;
    const words = q.replace(name, 'route');
    if (
      !limitedTo(
        words,
        licence
          ? /^(route|nmdpra|licen[cs]e|nigeria|need|required|obtain|get)$/
          : /^(route|nmdpra|mdogisp|service|permit|category|categories|major|speciali[sz]ed|or|be|fall|falls|under|apply|applies|need|choose|use|pick|class)$/,
      ) ||
      permit.authority !== 'NMDPRA'
    )
      return;
    const link = linkToRecord('route', route.id, ctx);
    if (!link) return;
    return respond(
      {
        kind: 'answer',
        title:
          (licence ? permit.title + ' — ' : route.name + ' — confirm the permit category with ') +
          permit.authority,
        reading: route.name + ', ' + choice.label + '.',
        query: {
          ...noQuery,
          intent: 'route',
          operation: 'describe',
          entities: ['route/' + route.id],
        },
        blocks: [prose(permit.title, permit.text)],
        cites: permit.cites,
        links: [link],
      },
      reading,
      ctx,
    );
  }
}

// Unqualified service permits have two different schedules. Let the visitor
// choose the regulator while retaining any named category in the follow-up.
function serviceCost(q: string, ctx: Context, ask: Ask) {
  if (
    !/\bservice permits?\b/.test(q) ||
    !/\b(fees?|costs?|price|how much|pay|charges?)\b/.test(q) ||
    !limitedTo(
      q,
      /^(upstream|midstream|downstream|service|permits?|fees?|costs?|price|pay|charges?|category|general|major|speciali[sz]ed|total)$/,
    )
  )
    return;
  const sector = q.match(/\b(upstream|midstream|downstream)\b/g) ?? [];
  const cats = q.match(/\b(general|major|speciali[sz]ed)\b/g) ?? [];
  if (sector.length > 1 || cats.length > 1) return;
  const options = ['NUPRC', 'NMDPRA'].map((label) => ({
    label,
    question: 'How much is the ' + (cats.length ? cats[0] + ' ' : '') + label + ' service permit?',
  }));
  if (sector.length) {
    const option = options[sector[0] === 'upstream' ? 0 : 1]!;
    return verified(ask, option.question, 'body/' + option.label.toLowerCase());
  }
  return respond(
    {
      kind: 'clarify',
      title: cats.length ? 'Which regulator?' : 'Which regulator and permit category?',
      reading: 'Choose the regulator to see its fees by category.',
      query: noQuery,
      options,
    },
    reading,
    ctx,
  );
}

function fee(q: string, ctx: Context, ask: Ask) {
  if (!/\b(fees?|charges?|costs?|pay|price|how much)\b/.test(q)) return;
  if (
    /\b(?:cac|corporate affairs commission)\b/.test(q) &&
    /\bname\b/.test(q) &&
    /\b(reserv(?:e|ing|ation))\b/.test(q) &&
    limitedTo(
      q,
      /^(cac|corporate|affairs|commission|schedule|small|company|reserve|reserving|name|reservation|fees?|charges?|costs?|pay|price)$/,
    )
  ) {
    const table = ctx.data.fees.find(
      (t) => t.id.startsWith('cac-fees-') && t.rows.some((r) => r.id === 'company-1-small'),
    );
    if (table) return verified(ask, 'CAC small company name reservation fee', table.source);
  }
  const body = serviceRegulator(q);
  if (!body || !/\b(permits?|ogisp|mdogisp)\b/.test(q)) return;
  const [category, other] = q.match(/\b(major|general|speciali[sz]ed)\b/g) ?? [];
  if (!category || other) return;
  const table = ctx.data.fees.find((t) => t.id === body + '-service-permits');
  if (!table) return;
  // A date is meaningful only when it names the actual regulations, never
  // as a licence to answer about a different year or a draft.
  const dated = q.replace(
    /\b(?:\d{4} (?:fees? )?regulations?|(?:fees? )?regulations? of \d{4})\b/g,
    (s) => (table.effectiveOn && s.includes(table.effectiveOn.slice(0, 4)) ? 'regulations' : s),
  );
  if (
    !limitedTo(
      dated,
      /^(major|general|speciali[sz]ed|category|ogisp|mdogisp|nmdpra|nuprc|service|permits?|fees?|charges?|price|costs?|pay|including|included|plus|and|with|total|overall|application|processing|portal|list|lists|listed|schedule|regulations?)$/,
    )
  )
    return;
  if (
    /\b(application|processing|charges?)\b/.test(q) &&
    !/\b(including|included|with|plus|and|total|overall)\b/.test(q)
  )
    return;
  return verified(
    ask,
    'How much is a ' + category + ' ' + body.toUpperCase() + ' service permit?',
    table.source,
  );
}

function explanations(q: string, ctx: Context, ask: Ask) {
  const body = /\b(nmdpra|nuprc)\b/.exec(q)?.[1];
  if (
    body &&
    /\b(regulates?|oversees?|supervises?|responsible)\b/.test(q) &&
    limitedTo(
      q.replace(body, 'regulator'),
      /^(regulator|regulates?|oversees?|supervises?|responsible|parts?|areas?|petroleum|industry|oil|and|gas|sectors?|operations?|activities|nigeria|nigerian)$/,
    )
  )
    return verified(ask, 'What is ' + body.toUpperCase() + ' responsible for?', 'term/' + body);
  const topic = q.replace(/\b(?:the )?(?:petroleum industry act|pia)\b/g, 'act');
  if (
    /\bhost communit(?:y|ies)\b/.test(topic) &&
    /\bcontributions?\b/.test(topic) &&
    /\b(calculat(?:e|ed|ion)|basis|based)\b/.test(topic)
  ) {
    const record = ctx.data.guide.find((g) => g.id === 'pia-host-community-money');
    const subject = topic.replace(/\b\d+(?:\.\d+)?%/g, (rate) =>
      record?.summary.match(/\b\d+(?:\.\d+)?%/g)?.includes(rate) ? 'rate' : rate,
    );
    if (
      limitedTo(
        subject,
        /^(act|host|community|communities|rate|contributions?|trust|calculation|calculate|calculated|basis|based|according|annual|yearly)$/,
      )
    )
      return verified(
        ask,
        'How is the host community contribution calculated?',
        'guide/pia-host-community-money',
      );
  }
  if (
    /\bgas flaring\b/.test(topic) &&
    /\b(exceptions?|allowed|permitted|legal)\b/.test(topic) &&
    limitedTo(
      topic,
      /^(act|when|legal|permitted|allow|allows|allowed|gas|flaring|exceptions?|ban|prohibition|rule|rules|against|according|there|any)$/,
    )
  )
    return verified(ask, 'What are the exceptions to gas flaring?', 'guide/pia-gas-flaring');
}

// A question about winning a paying customer is about a route, not retail prices.
function firstSale(q: string, ctx: Context, ask: Ask) {
  if (!/\b(first|initial)\b/.test(q) || !/\b(customers?|clients?)\b/.test(q)) return;
  for (const route of ctx.data.routes) {
    const name = routeName(q, route);
    if (
      !name ||
      !limitedTo(
        q.replace(name, 'route'),
        /^(first|initial|step|steps|new|into|winning|win|land|sign|find|finding|get|getting|paying|customer|customers|client|clients|route|with|when|towards?)$/,
      )
    )
      continue;
    const result = verified(
      ask,
      'How do I get my first paying customer for ' + route.name + '?',
      'route/' + route.id,
    );
    if (result && result.query.intent === 'route') return result;
  }
}

export function refineGuidance(
  text: string,
  ctx: Context,
  base: AskResponse,
  ask: Ask,
): AskResponse | undefined {
  if (base.kind === 'denied' || base.kind === 'clarify' || base.kind === 'help') return;
  const q = text
    .toLowerCase()
    .replace(/[’']/g, ' ')
    .replace(/[,?:!.]+(?=\s|$)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return (
    serviceCost(q, ctx, ask) ??
    combinedCapital(q, ctx, ask) ??
    (base.kind === 'not_covered' ? firstSale(q, ctx, ask) : undefined) ??
    renewal(q, ctx) ??
    permitChoice(q, ctx) ??
    definition(q, ctx) ??
    (base.kind === 'not_covered' ? fee(q, ctx, ask) : undefined) ??
    explanations(q, ctx, ask)
  );
}
