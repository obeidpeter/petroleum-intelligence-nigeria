// The blocks of the licensing round: how many there are, which ones, and where one of them lies.
// The list has no size, no state, no basin and no bidder. So every word has to be understood.
import { byId } from '../../../shared/by-id.ts';
import type { Context, Draft, TaggedQuestion } from '../../contract.ts';
import { linkToRecord } from '../../respond/links.ts';
import { listOf, lowerFirst, recordHeadline, capital } from '../../respond/words.ts';
import { namesOfKind, tokensOf, hasWord } from '../../taggers/span.ts';
import { unique } from '../../../shared/unique.ts';
import { certain } from '../confidence.ts';
import { prose } from '../../respond/blocks.ts';
import { contentQuery, wholeQuestion, type Reply } from '../reply.ts';
import { isAsking } from '../text-words.ts';

const terrains = ['Onshore', 'Shallow water', 'Deep offshore', 'Frontier'] as const;
type Terrain = (typeof terrains)[number];
/** "13 onshore", "14 in shallow water". */
const counted: Record<Terrain, string> = {
  Onshore: 'onshore',
  'Shallow water': 'in shallow water',
  'Deep offshore': 'deep offshore',
  Frontier: 'in frontier areas',
};

const plainWords =
  /^(names?|blocks?|oil|gas|petroleum|exploration|licensing|licences?|bid|bidding|round|offers?|offered|open|available|put|new|water|areas?|terrains?|location|located|lies?|kinds?|types?|category|not|ppl)$/;
/** Words that make sense only for a block with a name: "Is PPL 2A139 on land or at sea?" */
const wordsOfOne = /^(at|sea|water|contracts?|agreements?|comes?|with|under|psc)$/;
const contractWords = /^(contracts?|agreements?|psc)$/;
const superlative = /^(most|fewest|least)$/;
const sizeWords =
  /^(big|bigger|biggest|large|larger|largest|size|sizes|small|smaller|smallest|acreage|hectares|km|square|kilomet(er|re)s|km2|sq)$/;

export function blocksReply(q: TaggedQuestion, ctx: Context): Reply | undefined {
  const { tokens } = q;
  const { blocks, guide } = ctx.data;
  const [example] = blocks;
  if (!example) return undefined;
  const word = (index: number) => tokens[index]?.text ?? '';
  const named = namesOfKind(q, 'block');
  const inName = new Set(tokensOf(named));
  const speaksOfBlocks = hasWord(tokens, /^blocks?$/);
  /** "PPL 261", which is no block of the round. */
  const other = tokens.find(
    ({ index, text }) =>
      !inName.has(index) &&
      /^(ppl|block)$/.test(word(index - 1)) &&
      /^\d*[a-z]?\d{2,4}$/.test(text),
  );
  if (!speaksOfBlocks && !named.length && !other) return undefined;

  const asked = terrainsIn(q);
  const isSize = hasWord(tokens, sizeWords);
  const understood = tokens.filter(
    ({ index, text }) =>
      (isAsking(text) && text !== 'should') ||
      plainWords.test(text) ||
      superlative.test(text) ||
      sizeWords.test(text) ||
      (named.length > 0 && wordsOfOne.test(text)) ||
      inName.has(index) ||
      asked.words.includes(index) ||
      index === other?.index ||
      text === example.round,
  );
  if (understood.length < tokens.length) return undefined;

  const { round } = example;
  const cites = unique(blocks.map(({ source }) => source)).map((source) => ({ source }));
  const section = byId(guide, 'licensing-round-blocks');
  const reply = (
    entities: string[],
    operation: Draft['query']['operation'],
    draft: Pick<Draft, 'title' | 'reading' | 'blocks'>,
  ): Reply => ({
    score: certain,
    reason: `the question is about the blocks of the ${round} licensing round`,
    ...wholeQuestion(q),
    draft: {
      kind: 'answer',
      ...draft,
      query: contentQuery(entities, operation),
      cites: [...cites, ...(section?.paragraphs[0]?.cites ?? [])],
      links: [
        ...named
          .flatMap(({ value }) => value.ids)
          .slice(0, 1)
          .flatMap((id) => linkToRecord('block', id, ctx) ?? []),
        { label: `See the blocks of the ${round} licensing round`, to: 'licensing' },
      ],
    },
  });

  const name = `PPL ${other?.surface.toUpperCase()}`;
  if (other)
    return reply(section ? [`guide/${section.id}`] : [], 'describe', {
      title: `${name} is not on offer`,
      reading: `${name}, in the list of blocks of the ${round} licensing round.`,
      blocks: [
        prose(
          'Answer',
          `${name} is not among the ${blocks.length} blocks that NUPRC offers in the ${round} round.`,
        ),
      ],
    });

  const records = named
    .flatMap(({ value }) => value.ids)
    .flatMap((id) => blocks.find((block) => block.id === id) ?? []);
  if (records.length) {
    const about = records.map(
      ({ name, terrain, status }) => `${name}: ${terrain.toLowerCase()}, ${lowerFirst(status)}.`,
    );
    const names = listOf(records.map(({ name }) => name));
    const contracts = section?.paragraphs.find(({ text }) => text.includes('sharing contract'));
    const isContract = hasWord(tokens, contractWords);
    if (isContract && !contracts) return undefined;
    return reply(
      records.map(({ id }) => `block/${id}`),
      records.length > 1 ? 'compare' : 'describe',
      {
        title: names,
        reading: `${recordHeadline(names, records.length > 1 ? 'licensing blocks' : 'licensing block')}.`,
        blocks: [
          ...(isSize ? [prose('Answer', noSize)] : []),
          prose(isSize ? 'What is known' : 'Answer', about.join(' ')),
          ...(isContract && contracts
            ? [prose('Contract', `Category A is deep offshore. ${contracts.text}`)]
            : []),
        ],
      },
    );
  }
  if (isSize) return undefined;

  const wanted = asked.terrains.length ? asked.terrains : terrains;
  const found = asked.terrains.length
    ? blocks.filter(({ terrain }) => wanted.some((it) => it === terrain))
    : blocks;
  const counts = wanted
    .map((terrain) => ({ terrain, count: found.filter((it) => it.terrain === terrain).length }))
    .filter(({ count }) => count);
  const extreme = tokens.find(({ text }) => superlative.test(text))?.text;
  const isMost = extreme === 'most';
  const most = [...counts].sort((a, b) => (isMost ? b.count - a.count : a.count - b.count))[0];
  const asCounts = listOf(counts.map(({ terrain, count }) => `${count} ${counted[terrain]}`));
  const sum =
    counts.length > 1
      ? `${found.length} blocks: ${asCounts}.`
      : `${found.length} of the ${blocks.length} blocks are ${counts.map(({ terrain }) => counted[terrain]).join()}.`;
  const lists = counts.map(({ terrain, count }) =>
    prose(
      `${terrain}, ${count} blocks`,
      `${listOf(found.filter((block) => block.terrain === terrain).map((block) => block.name))}.`,
    ),
  );
  const isOnLand = wanted.includes('Onshore') && !wanted.includes('Frontier');
  /** The documents of the round contradict each other on frontier blocks. */
  const doubt = section?.paragraphs.find(({ text }) => text.includes('no frontier blocks'));
  return reply(section ? [`guide/${section.id}`] : [], 'list', {
    title: `Blocks of the ${round} licensing round`,
    reading: `${capital(asked.terrains.length ? listOf(wanted.map((it) => it.toLowerCase())) : 'all')} blocks on offer in the ${round} licensing round.`,
    blocks: [
      prose(
        'Answer',
        extreme && most
          ? `${isMost ? 'Most' : 'The fewest'} blocks are ${counted[most.terrain]}: ${most.count} of ${blocks.length}. ${sum}`
          : sum,
      ),
      ...lists,
      ...(isOnLand
        ? [
            prose(
              'Frontier areas',
              'The guidelines count frontier blocks apart. They are not in this number, although frontier areas are on land too.',
            ),
          ]
        : []),
      ...(doubt && asked.terrains.includes('Frontier')
        ? [prose('The documents differ', doubt.text)]
        : []),
    ],
  });
}

const noSize =
  'The list of blocks gives no size, so this site cannot say how large a block is or compare two of them.';

/** The terrains that the words name, and which words these are. "Not offshore" is all the others. */
export function terrainsIn({ tokens }: TaggedQuestion): { terrains: Terrain[]; words: number[] } {
  const found = new Set<Terrain>();
  const words: number[] = [];
  const word = (index: number) => tokens[index]?.text ?? '';
  for (const { index, text } of tokens) {
    const next = word(index + 1);
    if (/^(onshore|land)$/.test(text)) found.add('Onshore');
    else if (text === 'frontier') found.add('Frontier');
    else if (/^(shallow|shelf)$/.test(text)) found.add('Shallow water');
    else if (/^(deep|deepwater|ultradeep)$/.test(text)) found.add('Deep offshore');
    else if (text === 'offshore' && !/^(deep|shallow)$/.test(word(index - 1)))
      for (const terrain of ['Shallow water', 'Deep offshore'] as const) found.add(terrain);
    else if (text !== 'offshore') continue;
    words.push(index, ...(/^(water|offshore)$/.test(next) ? [index + 1] : []));
  }
  const isNegated = tokens.some(({ text }) => text === 'not');
  return {
    terrains: terrains.filter((terrain) => found.has(terrain) !== (isNegated && found.size > 0)),
    words,
  };
}
