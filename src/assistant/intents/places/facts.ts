// What a map record says, in the words of the site, and the sentences in which it says it.
import { statusText } from '../../../shared/asset-words.ts';
import { oncePer } from '../../../shared/once.ts';
import type { Entity } from '../../../shared/types.ts';
import type { Context, Draft, DraftBlock, ParsedQuery, Score } from '../../contract.ts';
import { splitName } from '../../lexicon/names.ts';
import { rootOf } from '../../lexicon/roots.ts';
import { linkingWords } from '../../lexicon/words.ts';
import type { Maybe } from '../../respond/blocks.ts';
import { linkToRecord, nameFor } from '../../respond/links.ts';
import { listOf, capital } from '../../respond/words.ts';
import { certain } from '../confidence.ts';
import type { Reader } from '../phrases.ts';

export type Asset = Entity.Asset;

/** What this intent would reply, and how sure it is that the question asks for it. */
export interface Plan {
  score: Score;
  draft: Draft;
}

/**
 * The description sentence by sentence, then what each source is cited for. How the mark of the
 * record was placed says nothing about the facility.
 */
export const sentencesOf = oncePer(({ description, evidence }: Asset): readonly string[] => [
  ...description.split(/(?<=[.?])\s+(?=[\p{Lu}“])/u),
  ...evidence.flatMap(({ supports }) => (/^position/i.test(supports) ? [] : supports)),
]);

export const isDesign =
  'A capacity says what a site is designed for, not what it produces or holds today.';
export const notClosed = 'A status that is not stated does not mean closed.';

export const runBy = ({ operator }: Asset): string =>
  operator ? `run by ${operator}` : 'no operator named';

/** For a line in a list, and for a question about nothing in particular. */
export const inShort = (asset: Asset): string =>
  `${asset.geography}. ${statusText(asset)}. ${capital(runBy(asset))}.`;

/** Everything that a record says about its subject. */
const textOf = oncePer((asset: Asset) =>
  [asset.name, ...asset.aliases, asset.geography, asset.operator, ...sentencesOf(asset)].join(' '),
);
export const isTold = (pattern: RegExp, asset: Asset): boolean => pattern.test(textOf(asset));

/**
 * The same without what a record says of others: "the partnership covers only Warri and Port
 * Harcourt" stands in the record of Kaduna, which is no refinery of that partnership.
 */
const ownTextOf = oncePer((asset: Asset) => {
  const ofOthers = /(,|^|(?<=\.)) [^.,;]*\bonly (\p{Lu}[^.;]*)/u;
  const [clause, , others] = ofOthers.exec(asset.description) ?? [];
  if (!clause || !others) return textOf(asset);
  const names = others.match(/\p{Lu}\w+/gu) ?? [];
  return [asset.name, ...asset.aliases, asset.geography, asset.operator, ...sentencesOf(asset)]
    .map((text) => text?.replace(clause, ''))
    .filter((text) => !names.some((name) => text?.includes(name)))
    .join(' ');
});
export const isOwn = (pattern: RegExp, asset: Asset): boolean => pattern.test(ownTextOf(asset));

/** Words for one matter begin like this, in a question and in a source. */
export const matters = [
  'commission|inaugurat|open|launch',
  'restart|reopen|resum|back',
  'start|beg[aiu]n|first|stream|production since',
  'shut|closed|stop',
  'complet|finish|ready|buil|due',
  'fid|final|investment decision',
  'repair|rehabilitat|restor',
  'renam|former|called|previous|old',
  'lease|licence|block|oml',
  'reserve|stock',
  'partner|agreement|deal|contract',
  'cover|includ',
];
/** Words that only join others. "The depots near Dangote refinery" and "without a permit" say more. */
export const isJoint = (word: string): boolean =>
  linkingWords.has(word) && !/^(near|around|outside|without|between)$/.test(word);

/**
 * What the site does not know, although the word may stand in a record: "the regulator". A "not"
 * that nothing else took would turn a list into its opposite.
 */
const elsewhere =
  /^(regulat|work|buy|sell|sale|exclu|new$|(not?|non|never|nor|neither|except|outside|without|between)$)/;

/** Finds a word of a question in a source. "Supplies" and "supplier" are alike, "25" and "250" not. */
export function patternOf(word: string): RegExp {
  const matter = matters.find((starts) => new RegExp(`^(${starts})`).test(word));
  const start = rootOf(word).slice(0, 5).replace(/\W/g, '.');
  return elsewhere.test(word)
    ? /^$/
    : new RegExp(/\d/.test(word) ? `\\b${start}\\b` : `\\b(${matter ?? start})`, 'i');
}

const wordsIn = (text: string) => ` ${splitName(text).join(' ')} `;

/** Whether a text has a name in it, word for word. */
export const speaksOf = (text: string, name: string): boolean =>
  wordsIn(text).includes(wordsIn(name));

const whereabouts = oncePer(({ name, aliases, geography }: Asset) =>
  wordsIn([name, ...aliases, geography].join(' ')),
);

/** The records with one of these towns in a name or in what they say about the place. */
export function inTowns(towns: readonly string[]): (asset: Asset) => boolean {
  const names = towns.map(wordsIn);
  return (asset) => names.some((name) => whereabouts(asset).includes(name));
}

/** The names of places in a list. The id of one that is no state is its name in words. */
export const placesOf = (ids: readonly string[], ctx: Context): string =>
  listOf(ids.map((id) => nameFor(`state/${id}`, ctx) ?? id.split('-').map(capital).join(' ')));

export const idsOf = (assets: readonly Asset[]): string[] => assets.map(({ id }) => `asset/${id}`);

/** A plan without the parts that are the same in every reply about the map. */
export const planOf = (
  reader: Reader,
  ctx: Context,
  {
    blocks,
    operation = 'describe',
    entities = [],
    pages = entities,
    kind,
    sure = certain,
    ...rest
  }: Pick<Draft, 'title' | 'reading' | 'cites'> & {
    kind?: Maybe<'not_covered'>;
    operation?: ParsedQuery['operation'];
    /** The records it is about, as "asset/bonga". */
    entities?: readonly string[];
    /** The records it links to, when they are others. */
    pages?: readonly string[];
    blocks: readonly Maybe<DraftBlock>[];
    sure?: number;
  },
): Plan => ({
  score: { score: sure, reason: rest.reading, ...reader.understood() },
  draft: {
    ...rest,
    kind: kind || 'answer',
    query: {
      intent: entities[0]?.startsWith('state/') ? 'state' : 'asset',
      operation,
      measures: [],
      periods: [],
      entities: [...entities],
    },
    blocks: blocks.flatMap((block) => block || []),
    links: [
      ...pages.flatMap((name) => {
        const [of, id = ''] = name.split('/');
        return linkToRecord(of as 'asset' | 'layer' | 'state', id, ctx) ?? [];
      }),
      { label: 'Open the map', to: 'map' },
    ],
  },
});
