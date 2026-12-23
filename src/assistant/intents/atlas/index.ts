import { linkAddress } from '../../../shared/links.ts';
import type { Entity } from '../../../shared/types.ts';
import { reply, text, type Context } from '../../common.ts';
import type { AskResponse, Block } from '../../contract.ts';

const words = (s: string) =>
  s
    .normalize('NFKD')
    .replace(/\p{Mark}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
const mentions = (q: string, name: string) => (' ' + q + ' ').includes(' ' + words(name) + ' ');

// State names that are also ordinary words, and the region that spans several states.
function places({ data, q }: Context) {
  const whole = words(q);
  const region = mentions(whole, 'niger delta');
  const rest = whole
    .replace(/\bniger delta\b|\briver niger\b/g, '')
    .replace(/\bdelta (?=between|from|of|in (?:oil|crude|gas|domestic))/g, '')
    .replace(/\b(?:a|the) plateau\b(?! state)|\bplateau(?:ed|ing)\b/g, '')
    .replace(/\b(?:pollute|contaminate|of the) rivers\b/g, '');
  const states = data.states.filter((s) =>
    [s.name, s.boundaryName, ...s.aliases].some((name) => mentions(rest, name)),
  );
  const zones = [...new Set(data.states.map((s) => s.zone))].filter((zone) => mentions(rest, zone));
  const areas = data.assets.flatMap((a) => {
    const local = a.geography.match(/^(.+?) area,/i)?.[1];
    return local && mentions(rest, local) ? [local] : [];
  });
  return { region, states, zones, areas };
}

/** Keep requests for more local figures away from the national series. */
export function geographic(ctx: Context): boolean {
  const { region, states, zones, areas } = places(ctx);
  const q = words(ctx.q);
  if (/\bbonny light\b/.test(q) && !states.length) return false;
  return (
    region ||
    !!(states.length || zones.length || areas.length) ||
    ctx.data.states.some((s) => mentions(q, s.capital)) ||
    /\b(?:states|by state|per state|each state|which state|what state|state (?:by state|level|figures?|data|breakdown|production)|local government|lgas?|regions?|regional|offshore|onshore|warri|escravos)\b/.test(
      q,
    )
  );
}

const layers = [
  ['refinery', /\brefiner(?:y|ies|is|ys)\b/],
  ['field', /\b(?:(?:oil|gas) ?)?fields?\b/],
  ['terminal', /\bterminals?\b/],
  [
    'processing',
    /\b(?:gas (?:processing )?|processing )plants?\b|\bgas processing (?:sites?|facilit(?:y|ies))\b/,
  ],
  ['pipeline', /\bpipe ?lines?\b/],
  ['depot', /\bdepots?\b/],
  ['lng', /\bn?lng (?:plants?|facilit(?:y|ies))\b/],
  ['cng', /\bcng (?:filling )?stations?\b/],
  ['power', /\bpower (?:plants?|stations?)\b/],
] as const;

// Permit an accidentally repeated letter in a long, distinctive name, but never
// guess a three-letter abbreviation or a name that is only a substring.
function named(q: string, asset: Entity.Asset) {
  const candidates = [asset.name, asset.id, ...asset.aliases];
  if (candidates.some((name) => mentions(q, name))) return true;
  return candidates.some(
    (name) => /^[a-z]{6,}$/i.test(name) && mentions(q.replace(/([a-z])\1+/g, '$1'), name),
  );
}

const mapLink = (id: string, label = 'View in atlas') => ({
  label,
  href: linkAddress('map/' + id),
});

function unsupported(
  q: string,
  layer: string | undefined,
  found: Entity.Asset[],
): [string, string] | undefined {
  if (
    /\b(?:owns?|owner(?:ship|s)?|operator|operated by|who runs|built by|cost|price|diameter|length|long|jobs?|vacanc(?:y|ies)|employment)\b/.test(
      q,
    )
  )
    return [
      'asset-activity',
      'The current map profiles do not verify this detail. The cited location records are available for reference.',
    ];
  if (
    /\b(?:commissioned|commissioning|first gas|opened|completion|completed)\b/.test(q) &&
    !found.some((a) => /commission|first gas|complet|opened/i.test(a.description))
  )
    return ['asset-activity', 'The cited records do not give the requested milestone.'];
  if (/\b(capacit(?:y|ies)|utili[sz]ation)\b/.test(q)) {
    if (found.length && found.every((a) => a.capacity) && !/utili[sz]ation/.test(q)) return;
    if (layer === 'refinery')
      return [
        'refinery-capacity',
        'The map has no verified capacity or utilisation figure for this request.',
      ];
    return [
      'asset-activity',
      'No verified capacity or utilisation figure is available for this request.',
    ];
  }
  if (/\b(?:production|produc(?:e[ds]?|ing)|output|per day|barrels?|processed|refined)\b/.test(q)) {
    if (layer === 'field')
      return [
        'field-production',
        'The national production series cannot establish output for an individual field.',
      ];
    if (layer === 'refinery')
      return [
        'refinery-output',
        'The pilot has no refinery output series. National upstream production cannot show how much a refinery processed.',
      ];
    return [
      'asset-activity',
      'This map has no monthly production figures for the requested asset.',
    ];
  }
  if (
    /\b(?:busy|activit(?:y|ies)|traffic|throughput|flow rates?|corrosion|leaks?|inspection|maintenance history|faults?|utili[sz]ed|pressure|integrity|outages?)\b/.test(
      q,
    )
  )
    return [
      'asset-activity',
      'The map documents broad locations and selected milestones. It has no live operating, throughput or condition records.',
    ];
  if (
    /\b(?:coordinates?|latitude|longitude|gps|exact (?:location|position|route)|distances?|nearest|closest)\b/.test(
      q,
    )
  )
    return [
      'asset-activity',
      'Only approximate positions are available. The atlas cannot support precise distances, navigation or engineering work.',
    ];
  if (/\b(?:working|operational|operating|running|active|online|operates?)\b/.test(q))
    return ['asset-activity', 'The cited milestones do not establish current operating status.'];
  return;
}

// Don't answer an unfamiliar named facility with a national list for its layer.
function unknownName(q: string) {
  const before = q.match(
    /\b([a-z0-9]+) (?:(?:crude )?(?:oil|gas|petroleum|lpg)(?: and gas)? ?)?(?:refinery|pipe ?line|terminal|(?:processing |power )?plant|field)\b/,
  )?.[1];
  const after = q.match(/\b(?:in|near|around|at|named|called) (?:the )?([a-z]+)\b/)?.[1];
  const extra = [before, after].find(
    (s) =>
      s &&
      !/^(?:a|an|the|any|my|your|our|this|that|which|what|where|of|is|one|every|no|show|me|us|list|find|locate|nearest|closest|largest|biggest|first|oldest|mapped|selected|national|nigeria|nigerian|map|atlas|oil|gas|petroleum|crude|processing|power|lpg|onshore|offshore|upstream|midstream|downstream|january|february|march|april|may|june|july|august|september|october|november|december)$/.test(
        s,
      ),
  );
  return extra ? extra.charAt(0).toUpperCase() + extra.slice(1) : undefined;
}

/** Search only published descriptions, never inferring state membership from a sketch. */
export function atlas(ctx: Context): AskResponse | undefined {
  const { data } = ctx;
  const q = words(ctx.q);
  if (
    /\b(?:bonny light|oilfield (?:equipment|maintenance|servic\w*|contractors?)|regulates?|permits?|licen[cs]es?|business|filling plant|boundar(?:y|ies))\b/.test(
      q,
    ) &&
    !/\blicen[cs]e area\b/.test(q)
  )
    return;
  const names = data.assets.filter((a) => named(q, a));
  const types = layers.filter(([, pattern]) => pattern.test(q)).map(([id]) => id);
  if (!types.length && /\bgas processing\b/.test(q)) types.push('processing');
  const gas =
    !types.length &&
    /\bgas (?:infrastructure|assets|facilities|installations)\b/.test(q) &&
    !/\boil\b/.test(q);
  const sectors = ['Upstream', 'Midstream', 'Downstream'].filter((s) => mentions(q, s));
  const { region, states, zones, areas } = places(ctx);
  const location = [
    ...(region ? ['Niger Delta'] : []),
    ...states.map((s) => s.boundaryName),
    ...zones,
    ...areas,
  ].join(', ');
  const general = /\b(?:map|atlas|infrastructure|assets?|facilities|installations?|plants?)\b/.test(
    q,
  );
  if (!(
    names.length ||
    types.length ||
    general ||
    (location && /^(?:what(?: is| s)? in|what do you (?:show|have) in|wetin dey for)\b/.test(q))
  ))
    return;
  if (!names.length && !types.length && /\b(?:production|sales|volumes?|output|chart)\b/.test(q))
    return;

  if (
    general &&
    /\b(?:accurate|accuracy|precision|precise|exact|distances?|approximate|(?:does|is|are) .*every|complete|comprehensive)\b/.test(
      q,
    ) &&
    !names.length
  ) {
    return reply(ctx, {
      title: 'What the map can show',
      intent: 'asset',
      operation: 'describe',
      interpretation: 'Extent and precision of the infrastructure atlas',
      sources: [data.boundary.source],
      blocks: [
        text('Background map', data.boundary.credit),
        text('Coverage', data.site.notes.mapCoverage),
        text('Use', 'The positions cannot support distance measurements or navigation.'),
      ],
      links: [mapLink('all')],
    });
  }

  const layer = types.length === 1 ? types[0] : undefined;
  const key = layer ?? names[0]?.layer;
  const typeLabel = data.layers.find((l) => l.id === layer)?.label ?? 'Infrastructure';
  const unidentified = !names.length && (types.length || general) ? unknownName(q) : undefined;
  const knownPlace = [location, ...states.flatMap((s) => [s.name, ...s.aliases])].some(
    (place) => unidentified && mentions(words(place), unidentified),
  );
  const unknown = knownPlace ? undefined : unidentified;
  // A region search uses a disclosed working grouping. This does not assign the
  // offshore fields to any state or treat Niger State as the Niger Delta.
  const delta = new Set([
    'abia',
    'akwa-ibom',
    'bayelsa',
    'cross-river',
    'delta',
    'edo',
    'imo',
    'ondo',
    'rivers',
  ]);
  const found = unknown
    ? []
    : data.assets.filter(
        (a) =>
          (!names.length || names.includes(a)) &&
          (!sectors.length || sectors.includes(a.sector)) &&
          (!gas || ['processing', 'pipeline'].includes(a.layer)) &&
          (!types.length || types.some((t) => a.layer === t)) &&
          (!region ||
            mentions(words(a.geography), 'niger delta') ||
            a.states.some((id) => delta.has(id))) &&
          (!states.length || states.some((s) => a.states.includes(s.id))) &&
          (!zones.length ||
            data.states.some((s) => a.states.includes(s.id) && zones.includes(s.zone))) &&
          (!areas.length || areas.some((area) => mentions(words(a.geography), area))) &&
          (!/\boffshore\b/.test(q) || a.offshore) &&
          (!/\bonshore\b/.test(q) || !a.offshore),
      );
  const scope = [names.length ? names.map((a) => a.name).join(', ') : typeLabel, unknown, location]
    .filter(Boolean)
    .join(' · ');
  const entities = [...states.map((s) => s.id), ...found.map((a) => a.id)];
  if (!found.length) {
    return reply(ctx, {
      title: 'No matching map record',
      intent: 'asset',
      kind: 'not_covered',
      topic: layer === 'depot' ? 'depots' : 'unmapped-asset',
      interpretation: scope,
      entities,
      blocks: [
        text(
          'Coverage',
          `There is no matching entry for ${scope} in this selection. An absent entry does not establish that an asset does not exist.`,
        ),
      ],
      links: [mapLink('all')],
    });
  }

  const gap = unsupported(q, key, found);
  const blocks: Block[] = [];
  const sources: string[] = [];
  if (gap) blocks.push(text('Evidence gap', gap[1]));
  const detail =
    found.length === 1 ||
    /\b(?:commissioned|commissioning|opened|delivery|status|first gas|cross|pass|through|route|when|describe)\b/.test(
      q,
    );
  for (const a of found) {
    const territory = a.states.map(
      (id) => data.states.find((s) => s.id === id)?.boundaryName ?? id,
    );
    const corridor = territory.length > 1 ? ' · ' + territory.join(', ') : '';
    const profile = detail ? ' ' + a.description : '';
    blocks.push(text(a.name, `${a.geography}${corridor}.${profile}`));
    if (found.length === 1) blocks.push(text('Location precision', a.precisionNote));
    const evidence = detail ? a.evidence : a.evidence.slice(0, 1);
    sources.push(...evidence.map((e) => e.source));
    if (a.location.source) sources.push(a.location.source);
    if (!gap && a.capacity && /\bcapacit(?:y|ies)\b/.test(q)) {
      blocks.push({
        type: 'stat',
        label: `${a.name} · ${a.capacity.basis} as of ${a.capacity.asOf}`,
        value: a.capacity.value,
        unit: a.capacity.unit,
      });
      sources.push(a.capacity.source);
    }
  }
  if (region)
    blocks.push(
      text(
        'Region',
        'This filter includes explicit Niger Delta references and mapped assets linked to Abia, Akwa Ibom, Bayelsa, Cross River, Delta, Edo, Imo, Ondo and Rivers.',
      ),
    );
  blocks.push(
    text(
      'Coverage',
      `${found.length} matching ${found.length === 1 ? 'record' : 'records'} in the atlas selection. This sample cannot establish a national total or concentration. Locations are approximate and pipeline routes are schematic.`,
    ),
  );
  return reply(ctx, {
    title: gap
      ? 'Asset information unavailable'
      : found.length === 1
        ? found[0]!.name
        : 'Selected infrastructure',
    intent: 'asset',
    ...(gap ? ({ kind: 'not_covered', topic: gap[0] } as const) : {}),
    operation: names.length === 1 ? 'locate' : 'list',
    interpretation: scope,
    entities,
    blocks,
    sources,
    links: [mapLink(found.length === 1 ? found[0]!.id : (layer ?? (gas ? 'gas' : 'all')))],
  });
}

export default { priority: 40, answer: atlas };
