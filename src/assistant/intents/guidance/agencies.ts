import { reply, text, type Context } from '../../common.ts';
import type { AskResponse, Block } from '../../contract.ts';

const agencyIds = [
  'nuprc',
  'nmdpra',
  'mpr',
  'nnpc',
  'neiti',
  'cac',
  'ncdmb',
  'nbs',
  'ndpc',
] as const;
type Agency = (typeof agencyIds)[number];

const mandates: Record<Agency, string> = {
  nuprc:
    'NUPRC oversees technical and commercial regulation of upstream petroleum activities and reports national production.',
  nmdpra:
    'NMDPRA oversees midstream and downstream activities, including transport, storage and retail. Check the activity and facility classification with the authority for specific licensing requirements.',
  mpr: 'The Federal Ministry of Petroleum Resources is the reference for federal petroleum policy.',
  nnpc: 'NNPC Limited is a company. Its own operating reports have a different scope from national regulatory statistics. For upstream regulation consult NUPRC, and for midstream or downstream licensing consult NMDPRA.',
  neiti: 'NEITI covers extractive industry transparency, reconciliation and audits.',
  cac: 'The Corporate Affairs Commission (CAC) handles company registration. Check the entity and filing requirements with CAC before launch. A separate sector permit may also apply.',
  ncdmb:
    'NCDMB covers Nigerian local content and vendor prequalification. Consult its services page for NOGIC JQS registration and confirm the required documents with the buyer for your tender.',
  nbs: 'The National Bureau of Statistics publishes the LPG Price Watch for household cooking gas. The retail benchmark cannot establish wholesale input costs.',
  ndpc: 'Check the Nigeria Data Protection Act 2023 and confirm personal data processing responsibilities with the Nigeria Data Protection Commission.',
};

/** A link to a fee schedule is evidence of where to check, not an individual invoice. */
export function fees(ctx: Context): AskResponse | undefined {
  const { q, data } = ctx;
  if (
    !/\b(fees?|charges?|how much|costs?|amounts?|prices?)\b/.test(q) ||
    !/\b(cac|registration|nuprc|nmdpra|permits?|licen[cs]\w*|ogisp|mdogisp|ncdmb|jqs)\b/.test(q)
  )
    return;
  if (
    !/\b(fees?|charges?|registration|register|permits?|ncdmb|jqs|licen[cs]\w*|ogisp|mdogisp)\b/.test(
      q,
    )
  )
    return;
  // Facility authorisations and local-content registration are outside the
  // service-permit fee schedules. Never substitute the nearest available fee.
  const source = /\b(nogic|ncdmb|jqs)\b/.test(q)
    ? 'ncdmb-jqs'
    : /\b(lpg|cooking gas|category d)\b/.test(q) && !/service permit|mdogisp|cac/.test(q)
      ? /plant/.test(q)
        ? 'lpg-plant'
        : 'lpg-category-d'
      : undefined;
  if (source)
    return reply(ctx, {
      intent: 'regulator',
      kind: 'not_covered',
      topic: 'statutory-fees',
      title: 'No verified amount',
      entities: [source === 'ncdmb-jqs' ? 'ncdmb' : 'nmdpra'],
      sources: [source],
      blocks: [
        text(
          'Coverage',
          'The pilot does not establish the charge for this activity. Confirm the applicable category and payable amount directly with ' +
            (source === 'ncdmb-jqs' ? 'NCDMB' : 'NMDPRA') +
            '.',
        ),
      ],
    });
  const id = /\bcac\b|company registration|register (?:a|my) company/.test(q)
    ? 'cac'
    : /\b(nuprc|upstream|ogisp)\b/.test(q)
      ? 'nuprc'
      : /\b(nmdpra|midstream|downstream|mdogisp)\b/.test(q)
        ? 'nmdpra'
        : undefined;
  const lookup =
    /\b(where|link|schedule|portal|website|find|see|check)\b/.test(q) && !/how much/.test(q);
  const schedules = data.sources.filter((s) => s.kind === 'fees' && (!id || s.publisherId === id));
  if (!schedules.length) return;
  return reply(ctx, {
    intent: 'regulator',
    operation: 'describe',
    kind: lookup ? 'answer' : 'not_covered',
    ...(!lookup ? { topic: 'statutory-fees' } : {}),
    title: (id ? id.toUpperCase() + ' ' : '') + 'Official fee schedules',
    entities: schedules.map((s) => s.publisherId),
    sources: schedules.map((s) => s.id),
    blocks: [
      text(
        'Coverage',
        'The pilot links to official schedules. An amount payable for an individual application is unavailable.',
      ),
      ...schedules.map((s) => text(s.shortLabel, s.gaps)),
    ],
  });
}

export function agencies(ctx: Context): AskResponse | undefined {
  const { q, data } = ctx;
  const ids = new Set<Agency>();
  const regulator =
    /\b(regulat\w*|agency|authority|oversee\w*|issues?|in charge|responsible|licen[cs]\w*|give\w*|handles?|monitor\w*|body|oversees?)\b/.test(
      q,
    );
  if (
    !/\b(?:what does|what is the role of|which body|who regulates|who oversees|who reports|who publishes)\b/.test(
      q,
    ) &&
    /\b(job\w*|head|chair\w*|president|director|who runs|dividend\w*|share\w*|earn\w*|turnover|revenue|rounds?|vacanc\w*|statement|production|output|how much|monthly|figure\w*|salary|employ\w*|timeline|when|headquarters|forecast\w*|address|phone|dates?)\b/.test(
      q,
    )
  )
    return;
  if (
    /\b(price|share|output|change|production|produced|figures?|table|report|sales|volume)\b/.test(
      q,
    ) &&
    !/\b(role|oversees|regulates|publishes|do about|responsible|handles|who reports)\b/.test(q)
  )
    return;
  if (/\bprices?\b/.test(q) && !/publish\w*|survey|which agency|who (?:collects|reports)/.test(q))
    return;
  for (const id of agencyIds) {
    const source = data.sources.find((s) => s.id === (id === 'ncdmb' ? 'ncdmb-jqs' : id));
    if (
      new RegExp('\\b' + id + '\\b').test(q) ||
      (source && q.includes(source.publisher.toLowerCase()))
    )
      ids.add(id);
  }
  if (/\bwho (?:reports|publishes)\b.*\b(oil|gas|crude)\b.*\b(production|output)\b/.test(q))
    ids.add('nuprc');
  if (/\b(nogic|jqs|local content|nigerian content)\b/.test(q)) ids.add('ncdmb');
  if (/\bministry of petroleum|petroleum policy|oil and gas policy/.test(q)) ids.add('mpr');
  if (/\b(data protection|data privacy)\b/.test(q)) ids.add('ndpc');
  if (/register.*company|company registration/.test(q)) ids.add('cac');
  if (/\baudit\w*\b/.test(q) && /oil and gas|extractive/.test(q)) ids.add('neiti');
  if (/\b(lpg|cooking gas)\b/.test(q) && /\bprices?\b/.test(q)) ids.add('nbs');
  if (regulator) {
    if (/\b(upstream|exploration|drilling)\b/.test(q)) ids.add('nuprc');
    if (/\b(downstream|midstream|pipelines?|petrol stations?|filling stations?|retail)\b/.test(q))
      ids.add('nmdpra');
  }
  if (/\bogisp\b/.test(q)) ids.add('nuprc');
  if (/\bmdogisp\b/.test(q)) ids.add('nmdpra');
  if (!ids.size) return;
  if (ids.size === 1 && ids.has('nmdpra') && /licen[cs]\w*|permits?/.test(q)) {
    return reply(ctx, {
      intent: 'regulator',
      kind: 'clarify',
      title: 'Which activity needs an NMDPRA permit?',
      entities: ['nmdpra'],
      blocks: [
        text(
          'Scope',
          'The appropriate pathway depends on the activity. Eligibility for a specific applicant or site is not established here.',
        ),
      ],
      options: [
        { label: 'LPG retail', question: 'What licence do I need for LPG distribution?' },
        { label: 'LPG plant', question: 'What approval does an LPG filling plant need?' },
        {
          label: 'Service contractor',
          question: 'Which permits apply to downstream oilfield equipment maintenance?',
        },
      ],
      sources: ['nmdpra'],
    });
  }
  const sources = new Set<string>();
  const blocks: Block[] = [];
  for (const id of ids) {
    const source = data.sources.find((s) => s.id === (id === 'ncdmb' ? 'ncdmb-jqs' : id));
    if (!source) continue;
    let description = mandates[id];
    if (id === 'nnpc') {
      sources.add('nuprc');
      sources.add('nmdpra');
    }
    if (id === 'neiti') {
      if (source.period) description += ' The listed industry audit covers ' + source.period + '.';
      if (source.link.status !== 'ok')
        description +=
          ' The last link check was unsuccessful. Confirm the publication directly with NEITI.';
    }
    if (id === 'nmdpra' && /\bmdogisp\b/.test(q)) {
      sources.add('nmdpra-service');
      description +=
        ' Confirm the MDOGISP service permit category with NMDPRA for your specific activity.';
    }
    if (id === 'nuprc' && /ogisp|licen[cs]\w*|permits?/.test(q)) {
      sources.add('nuprc-service');
      description +=
        ' For upstream services, confirm the Oil and Gas Industry Service Permit category for your scope.';
    }
    sources.add(source.id);
    blocks.push(text(id.toUpperCase(), source.publisher + '. ' + description));
  }
  if (!blocks.length) return;
  return reply(ctx, {
    title: [...ids].map((id) => id.toUpperCase()).join(' and '),
    intent: 'regulator',
    operation: ids.size > 1 ? 'compare' : 'describe',
    entities: [...ids],
    blocks,
    sources: [...sources],
  });
}
