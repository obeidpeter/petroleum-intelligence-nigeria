// Replies about the map records that a question names. Each gives the whole description of a
// record, so that no condition is lost, and its title says no more than the sources do.
import type { Context, DraftBlock } from '../../contract.ts';
import { basisText, capacityText, isAhead, statusText } from '../../../shared/asset-words.ts';
import { sentencesBlock, type Maybe } from '../../respond/blocks.ts';
import { listOf, lowerFirst } from '../../respond/words.ts';
import { certain, weak } from '../confidence.ts';
import type { Reader } from '../phrases.ts';
import {
  idsOf,
  inShort,
  isDesign,
  notClosed,
  planOf,
  runBy,
  sentencesOf,
  placesOf,
  type Asset,
  type Plan,
} from './facts.ts';
import { requests, readRequest, type Facet, type Request } from './request.ts';
import { unique } from '../../../shared/unique.ts';

/** What one record says to one part of a question. */
interface Reply {
  /** For the title, after the name of the record. */
  says?: Maybe<string>;
  /** What the reader has to know with it. */
  notes: readonly Maybe<string>[];
  stat?: DraftBlock;
  /** The record has no answer to this part. */
  isDenied?: boolean;
}

/** `named` has a list for each name in the question, because two plants can share one name. */
export function aboutRecords(
  reader: Reader,
  named: readonly (readonly Asset[])[],
  ctx: Context,
): Plan {
  const all = unique(named.flat());
  const request = readRequest(reader, all, named.length > 1);
  const { facets, missing, told, isCompared } = request;
  // "The Butane Energy plant commissioned in August 2026" fits one of three plants.
  const fits = all.map((asset) => bestOf(asset, told).fit);
  const assets = all.filter((_, at) => named.length > 1 || fits[at] === Math.max(...fits));

  const names = listOf(assets.map(({ name }) => name));
  const replies = assets.map((asset) => ({
    asset,
    own: facets.map((facet) => sayings[facet](asset, request, ctx)),
  }));
  const isAlone = assets.length === 1;
  const isMissing = missing[0];
  return planOf(reader, ctx, {
    kind:
      (isMissing || replies.every(({ own }) => own[0] && own.every(({ isDenied }) => isDenied))) &&
      'not_covered',
    sure: isMissing ? weak : certain,
    title: isMissing
      ? `${names}: what the record says`
      : isCompared
        ? `${names}: separate records on this map`
        : replies
            .map(({ asset, own }) => {
              // For three plants with one name, the first thing asked is enough.
              const isMany = assets[2];
              const says =
                own
                  .slice(0, isMany ? 1 : 9)
                  .flatMap((reply) => reply.says || [])
                  .join('; ') || (isMany ? '' : withoutStop(sentencesOf(asset)[0]));
              return says ? `${asset.name}: ${says}` : asset.name;
            })
            .join('; '),
    reading: isMissing
      ? `The assistant found no exact answer to “${missing.join(' ')}”. What the record says is below, and it may help.`
      : `${names} on the map: ${listOf(facets) || 'details'}.`,
    operation: facets[0] === 'location' ? 'locate' : 'describe',
    entities: idsOf(assets),
    blocks: replies.flatMap(({ asset, own }) => {
      const { name, description } = asset;
      return [
        ...own.map(({ stat }) => stat),
        sentencesBlock(
          `What to know${isAlone ? '' : `: ${name}`}`,
          ...own.flatMap(({ notes }) => notes),
          facets.every((facet) => facet === 'details') && inShort(asset),
        ),
        sentencesBlock(isAlone ? 'What the sources say' : name, description),
      ];
    }),
    cites: assets.flatMap(({ evidence }) => evidence),
  });
}

const withoutStop = (sentence = '') => sentence.replace(/\.$/, '');

/**
 * The sentence of a record that speaks of the most things in the question. One of the description
 * is a whole sentence, so it goes before the note of a source with one thing more.
 */
export function bestOf(asset: Asset, patterns: readonly RegExp[], needed = /./) {
  let best = { text: '', fit: 0 };
  for (const text of sentencesOf(asset)) {
    const found = patterns.filter((pattern) => pattern.test(text)).length;
    const fit = found && found + Number(asset.description.includes(text));
    if (fit > best.fit && needed.test(text)) best = { text, fit };
  }
  return best;
}

const sayings: Record<Facet, (asset: Asset, request: Request, ctx: Context) => Reply> = {
  location(asset, { has, facets }, ctx) {
    const { geography, states, offshore, precisionNote } = asset;
    const isExact = has(requests.exact);
    const isDenied = isExact && !facets[1];
    return {
      says: isDenied
        ? 'no surveyed position'
        : has(requests.states) && states[1]
          ? placesOf(states, ctx)
          : (has(requests.shore) && !/shore/i.test(geography)
              ? `${offshore ? 'off' : 'on'}shore, `
              : '') + geography,
      isDenied,
      notes: [
        `${geography}.`,
        offshore && 'It is offshore, so it is in no state.',
        precisionNote,
        isExact &&
          'No position on this map is good enough for navigation, digging or a land search.',
      ],
    };
  },
  status: (asset) => ({
    says: lowerFirst(statusText(asset)),
    notes: [asset.status === 'not-stated' && notClosed],
  }),
  operator(asset, { has }) {
    const { text } = bestOf(asset, [
      /\bown(ed|s)\b|belongs|\bheld by|subsidiary|joint (company|venture)/,
    ]);
    return {
      says:
        runBy(asset) +
        (has(requests.owns) ? `; ${withoutStop(text) || 'the record names no owner'}` : ''),
      notes: [],
    };
  },
  capacity(asset, { has, unit: asked = '' }) {
    const { value = 0, unit = '' } = asset.capacity ?? {};
    if (
      !asset.capacity ||
      (has(requests.stores) && / per |MW/.test(unit)) ||
      (has(requests.daily) && !unit.includes(' per ')) ||
      !new RegExp(asked, 'i').test(unit)
    )
      return {
        says: `no ${value ? 'such ' : ''}capacity on this map`,
        isDenied: true,
        notes: [
          'The map shows a capacity only when the operator, the project or a public body states it.',
        ],
      };
    return {
      says: capacityText(asset.capacity) + (isAhead(asset) ? ', planned' : ''),
      stat: { type: 'stat', label: isAhead(asset) ? 'Planned capacity' : 'Capacity', value, unit },
      notes: [
        basisText(asset.capacity),
        isDesign,
        asked && unit === 'm³' && 'One cubic metre (m³) is 1,000 litres.',
      ],
    };
  },
  dates(asset, { told, events }) {
    const { text } = bestOf(asset, [...events, ...told], /\b(19|20)\d\d\b/);
    // "When will it be ready": the first thing to know is that it is not.
    const status = isAhead(asset) ? `${lowerFirst(statusText(asset))}; ` : '';
    return text
      ? { says: status + withoutStop(text), notes: [] }
      : { says: 'no date for this in the record', isDenied: true, notes: [] };
  },
  details(asset, { told }) {
    return { says: withoutStop(bestOf(asset, told).text), notes: [] };
  },
};
