// Which map records a question asks for: a kind of facility, a place, a status, a company, and any
// word that stands in the records themselves, such as "LPG" or "OML 118". A word that no record has
// is not understood, and then there is no list.
import { statusNames } from '../../../shared/asset-words.ts';
import type { Context, Span } from '../../contract.ts';
import { listOf, lowerFirst } from '../../respond/words.ts';
import { spansOf, indexesOf } from '../../taggers/span.ts';
import type { Reader } from '../phrases.ts';
import { inTowns, isJoint, isOwn, matters, patternOf, placesOf, type Asset } from './facts.ts';

type Place = Span<'place'>['value'];
export interface Names {
  L: readonly Span<'entity'>[];
  P: readonly Span<'place'>[];
  B: readonly Span[];
}

/** What each status is called in a question, and its ids. The first line that fits counts. */
const statuses: readonly (readonly [words: string, meant: string])[] = [
  ['not( yet)? (finish|complet|built|ready)~|un~ed', 'under-construction planned'],
  [
    '(not|non)( \\w+)? (work|operati|running|function|activ|open|produc)~|inactive',
    'commissioning under-construction rehabilitation idle planned',
  ],
  ['work(ing|s)?|operati(onal|ng)|running|function~|active|open|producing', 'operating'],
  ['(under|in) construction|being (built|constructed)', 'under-construction'],
  ['planned|proposed', 'planned'],
  ['(under|in|being) re~', 'rehabilitation'],
  // One that is being restored is shut as well.
  ['idle|shut( down)?|closed|stopped|down', 'idle rehabilitation'],
];

const anyFacility =
  '((petroleum|oil and gas|oil|gas|energy) )?(facilit~|infrastructure|assets?|records|projects?)|everything|anything';
/** Words of a request for a list. They add no condition, or one that was read already. */
const forList =
  'get|got|exist~|cover~|includ~|belong~|part of|locat~|situated|found|tak~|carr~|where|near|around|along|pass~|cross~|go(es)?|runs?|reach~|how many|total|every|names?|status~|plants?|states?|(kind|type|sort)s?|(place|site|layer)s?|look( up)?|(right )?now|today|current~|present~|moment|still|most';

export type Selection = NonNullable<ReturnType<typeof readSelection>>;

export function readSelection(reader: Reader, names: Names, ctx: Context) {
  const { has, take, text, q } = reader;
  const { assets, layers } = ctx.data;
  // "What is a refinery" asks for a meaning, "who owns NNPC" is not about the map, and "does your
  // map show every depot" is about this site.
  if (
    /^ (what|define|explain) ((is|be) an? |are L $|.* (mean|stand))|who.* B|by nigeria |^ (is|are|do|does) (?!all .*(shut|closed|idle|down|work|run|operat)).*(all|every|full|exact) /.test(
      text,
    )
  )
    return undefined;
  /** What the records have to fulfil, and how the title says it. */
  const tests: ((asset: Asset) => boolean)[] = [];
  const said: string[] = [];

  const kinds = new Set(names.L.flatMap(({ value }) => value.ids));
  if (has('fpsos?|fsos?')) kinds.add('terminal');
  if (has('modular')) {
    kinds.add('refinery');
    // Every modular refinery is a small one, and only some records say so.
    take('small|smaller|mini|little');
  }
  const isAnyKind = take(anyFacility);
  const isMap = take('map~');

  const places = names.P.map(({ value }) => value);
  const isTown = ({ kind }: Place) => kind === 'town' || kind === 'country';
  const areas = places.filter((place) => !isTown(place));
  const states = areas.flatMap((area) => area.states);
  const isOutside = take('(outside|except|excluding|not)( (those|the|in|located))* P');
  if (areas[0]) {
    // The Niger Delta goes on at sea, where a record has no state. It names the Niger Delta or the
    // state off whose coast it lies.
    const coast = areas.some(({ id }) => id === 'niger-delta')
      ? ['Niger Delta', ...states.map((id) => `${placesOf([id], ctx)} State`)]
      : [];
    const isIn = ({ states: own, offshore, geography }: Asset) =>
      own.some((id) => states.includes(id)) ||
      (offshore && coast.some((name) => geography.includes(name)));
    tests.push((asset) => isIn(asset) !== isOutside);
    const own = areas.map(({ id, kind }) => (kind === 'state' ? '' : 'the ') + placesOf([id], ctx));
    said.push(`${isOutside ? 'outside' : 'in'} ${listOf(own, 'or')}`);
  }
  const towns = places.filter(isTown).map(({ id }) => placesOf([id], ctx));
  const isInTown = towns[0] ? inTowns([...new Set(towns)]) : undefined;
  const isSea = take('offshore|at sea');
  if (isSea !== take('onshore|on land')) {
    tests.push(({ offshore }) => offshore === isSea);
    said.push(isSea ? 'at sea' : 'on land');
  }

  // "And when was each commissioned?" That is no condition, and every line of the list says it.
  const events = take('when') ? dated(reader) : [];

  const isWho = take('who|compan~|operat(ors?|es?|ed)|own(ers?|s|ed)?|manage[sd]?|(run )?by');
  // A record names the company that runs it first. Its first word is what people call it.
  const company =
    (names.B[0]
      ? q.tokens[names.B[0].start]
      : isWho &&
        q.tokens.find(
          ({ text: word }) =>
            !/^(all|first|green|general|star|west|universal|nigerian?|african|oriental)$/.test(
              word,
            ) && assets.some((asset) => callOf(asset) === word),
        )) || undefined;
  if (company) {
    reader.add([company.index]);
    tests.push((asset) => callOf(asset) === company.text);
  }

  const byState = !places[0] && has('(which|what|by|per|each) states?');
  const [, meant = ''] = statuses.find(([words]) => take(words)) ?? [];
  // "The largest" and "refineries by capacity". Without a state, most is said of a size.
  const extreme = spansOf(q, 'operation').find(({ value }) => /^m(ax|in)$/.test(value.name));
  const isSize = take('(installed )?(capacit~|sizes?)');
  if (extreme) reader.add(extreme.tokens);
  const size = extreme?.value.name;
  // The highest export is not on the map, and capacities of several sites do not add up.
  if (!byState && has(isSize ? 'total' : '(high|low)est|most')) return undefined;

  take(forList);
  const loose: string[] = [];
  const base = kinds.size ? assets.filter(({ layer }) => kinds.has(layer)) : assets;
  for (const { tokens, span: other } of reader.left()) {
    if (/period|operation/.test(other?.type ?? '')) return undefined;
    for (const { text: word, surface } of tokens)
      if (!isJoint(word)) {
        const pattern = patternOf(word);
        tests.push((asset) => isOwn(pattern, asset));
        loose.push(surface);
      }
    reader.add(indexesOf(tokens));
  }
  const wide = base.filter((asset) => tests.every((test) => test(asset)));
  const close = isInTown ? wide.filter(isInTown) : wide;
  // "What is in Kogi? I am from Lokoja": without a record that names the town, those of the state.
  const isWide = !close[0] && areas.length > 0 && !loose[0];
  const scope = isWide ? wide : close;
  const named = [...(isWide ? [] : towns), ...(loose[0] ? [`“${loose.join(' ')}”`] : [])];
  if (named[0]) said.push(`whose record names ${listOf(named)}`);
  // Without a facility, a word that stands in a record is chance: "how many blocks are in Bayelsa".
  // And "what does NNPC do" does not ask what NNPC runs.
  const isFacility = kinds.size || isAnyKind || has('o[mp]l \\d+');
  // "How much gas do power plants get" asks for an amount, and not for the plants.
  if (loose[0] && spansOf(q, 'question').some(({ value }) => value.word === 'how-much'))
    return undefined;
  if (!isFacility && (loose[0] || (company && !isWho && !isMap))) return undefined;
  // Words that no record has were not understood.
  const isNamed = isFacility || places[0] || company;
  if (isNamed ? !scope[0] && (company || loose[0]) : !isMap || loose[0]) return undefined;
  if (company) said.push(`run by ${scope[0]?.operator?.split(/[ ,]/)[0]}`);
  return {
    /** Empty for facilities of every kind. */
    layers: layers.filter(({ id }) => kinds.has(id)),
    /** "on this map in Rivers". */
    on: ['on this map', ...said].join(' '),
    /** The records that fit everything but the status. */
    scope,
    /** Those that also have the status. */
    found: scope.filter(({ status }) => !meant || meant.includes(status)),
    /** The statuses asked for, in words. */
    status: meant.includes('idle planned')
      ? 'not operating'
      : meant &&
        meant
          .split(' ')
          .map((id) => lowerFirst(statusNames[id as Asset['status']]))
          .join(' or '),
    /** The states of the places in the question. */
    states: isOutside ? [] : states,
    /** Whether one of the kind is at sea, where it is in no state. */
    isAtSea: base.some(({ offshore }) => offshore),
    isWho,
    /** What happened on the day that is asked for: "commissioned". */
    events,
    /** A word was only found in the records. An intent that knows what it means goes first. */
    isLoose: loose.length > 0,
    byState,
    isMost: has('most|highest'),
    /** By capacity: 1 when the largest come first, and -1 when the smallest do. */
    order: byState || !(isSize || extreme) ? 0 : size === 'min' ? -1 : 1,
  };
}

/** Takes the words that say what happened, and gives what to look for in a record. */
function dated({ q, take }: Reader): RegExp[] {
  const isEvent = new RegExp(`^(${matters.join('|')})`);
  take(`(${matters.join('|')})~|each`);
  return q.tokens.flatMap(({ text }) => (isEvent.test(text) ? patternOf(text) : []));
}

const callOf = ({ operator = '' }: Asset) => operator.toLowerCase().split(/[ ,]/)[0];
