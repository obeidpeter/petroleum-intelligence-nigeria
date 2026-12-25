import type { AskResponse, Context } from '../../assistant/contract.ts';
import { answerFrom, entryOf } from '../../assistant/intents/glossary/entry.ts';
import { prose, noQuery } from '../../assistant/respond/blocks.ts';
import { respond } from '../../assistant/respond/index.ts';
import { linkToRecord } from '../../assistant/respond/links.ts';
import { lowerFirst } from '../../assistant/respond/words.ts';
import { index } from './slots.ts';
import { isOffer, orOffer, propose, type Found } from './plan.ts';
import type { LeftOver } from './usage.ts';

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

export function glossary(q: string, ctx: Context, ask: Ask, left: LeftOver): Found {
  const expanded = q.replace(
    /\b(associated|non associated) (and|from|versus|or|with) ((?:non )?associated) gas\b/g,
    '$1 gas $2 $3 gas',
  );
  const found = index(ctx).entry.match(expanded, 'entry');
  if (!found || found.ids.length > 2 || new Set(found.ids).size !== found.ids.length) return;
  const terms = found.ids.flatMap((id) => ctx.data.glossary.find((t) => t.id === id) ?? []);
  if (terms.length !== found.ids.length) return;
  const text = found.text.replace(
    /\b(gas|oil|production) (statistics|tables|figures|reports|data)\b/g,
    (_, field: string, group: string) =>
      terms.every((t) => (t.term + ' ' + t.definition).toLowerCase().includes(field)) ? group : _,
  );
  const plan = propose(
    text,
    'actually really ordinary plain terms definition differs apart why listed separately category results figures reporting separate treated different',
    left.record,
  );
  if (!plan || (terms.length === 2 ? plan.task !== 'contrast' : plan.task !== 'meaning')) return;
  if (
    terms.length === 1 &&
    !/\b(what|meaning|define|defined|definition|explain|describe|stand|counts|qualifies|mean)\b/.test(
      text,
    )
  )
    return;
  if (
    terms.length === 2 &&
    !/\b(same|compare|compared|unlike|identical|contrast|separate|separately|differ|different|difference|differs|apart|distinguish)\b/.test(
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
  const plan = propose(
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
  const check = (question: string) => orOffer(plan, question, verified(ask(question), entity));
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
    if (r?.citations.some((c) => c.id === asset.capacity!.source))
      return orOffer(plan, question, r);
  }
  if (
    label === 'operator' &&
    /\b(who|runs|operates|operator|responsible|responsibility|manages|whose|operating)\b/.test(
      text,
    ) &&
    asset.operator
  )
    return check('Who operates ' + name + '?');
  if (
    label === 'location' &&
    /\b(where|states?|location|locate|located|part|situated|find)\b/.test(text)
  )
    return check('What is the location of ' + name + '?');
  if (
    label === 'status' &&
    /\b(status|construction|operating|commissioned|running|active|idle|online|operational)\b/.test(
      text,
    )
  )
    return check('What is the status of ' + name + '?');
}

export function business(q: string, ctx: Context, ask: Ask, left: LeftOver, topic?: string): Found {
  const found = index(ctx).venture.match(q, 'venture');
  if (!found || found.ids.length !== 1) return;
  const route = ctx.data.routes.find((r) => r.id === found.ids[0]);
  if (!route) return;
  const text = found.text;
  const plan = propose(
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
  const check = (prompt: string) =>
    orOffer(plan, prompt + name, verified(ask(prompt + name), 'route/' + route.id));
  if (
    task === 'demand' &&
    (!topic || topic === 'demand') &&
    /\b(validate|research|ask|test|talk|check)\b/.test(text)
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
  const plan = propose(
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
