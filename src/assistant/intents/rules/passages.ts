// Finds the sentences of the business routes that answer a question about a rule, a penalty or a
// condition: "can I lease the equipment", "how far from a school". Nothing is made up here: the
// reply is what the route says, with the sentences around it that limit it.
import { byId } from '../../../shared/by-id.ts';
import { oncePer } from '../../../shared/once.ts';
import type { SiteData } from '../../../shared/types.ts';
import type { Draft } from '../../contract.ts';
import { conceptsIn, namedIn, sentencesIn, type Route } from '../business.ts';
import { unique } from '../../../shared/unique.ts';

type Cites = NonNullable<Draft['cites']>;

export interface Passage {
  route: Route;
  /** The title of the permit or step, or what else it is. */
  part: string;
  kind: 'permit' | 'step' | 'cost' | 'risk';
  /** Who gives the permit, or charges the fee. */
  authority?: string;
  sentences: readonly { text: string; concepts: ReadonlySet<string> }[];
  /** Those of the sentences and of the title. */
  concepts: ReadonlySet<string>;
  cites: Cites;
}

interface Library {
  passages: readonly Passage[];
  /** In how many passages the same sentence stands. A general rule is in several routes. */
  repeated(sentence: string): number;
  /** How much a concept says: the fewer passages have it, the more. */
  weight(concept: string): number;
}

const library = oncePer((data: SiteData): Library => {
  const passages = data.routes.flatMap((route): Passage[] => {
    const read = (text: string) =>
      // "Custody transfer equipment" transfers no licence.
      conceptsIn(text.replaceAll('custody transfer', 'custody'), !/lubricant/.test(route.id));
    const make = (
      kind: Passage['kind'],
      part: string,
      text: string,
      cites: Cites = [],
      validity?: string,
    ): Passage => ({
      route,
      part,
      kind,
      sentences: [
        ...sentencesIn(text).map((item) => ({ text: item, concepts: read(item) })),
        // How long a permit lasts is one statement with its conditions.
        ...(validity ? [{ text: validity, concepts: read(`${validity} valid renew`) }] : []),
      ],
      concepts: read(`${part} ${text} ${validity ? `${validity} valid renew` : ''}`),
      cites,
    });
    return [
      ...route.permits.map(({ title, text, validity, cites, authority }) => ({
        ...make('permit', title, text, cites, validity),
        authority,
      })),
      // One step says how to use the map of this site, and that is no rule.
      ...route.steps.flatMap(({ id, title, text }) =>
        id === 'intelligence' ? [] : make('step', title, text),
      ),
      ...route.costs.flatMap(({ id, label, note, fee }) => {
        const authority = fee && byId(data.fees, fee.table)?.authority;
        return note
          ? {
              ...make('cost', label, note),
              concepts: read(`${id} ${label} ${note}`),
              ...(authority ? { authority } : {}),
            }
          : [];
      }),
      make('cost', 'Costs', route.costNote),
      ...(route.workingCapitalBasis
        ? [make('cost', 'Working capital', route.workingCapitalBasis)]
        : []),
      ...(route.stopIf ?? []).map((text) => make('risk', 'Reasons not to start', text)),
    ];
  });
  const count = new Map<string, number>();
  for (const { concepts } of passages)
    for (const concept of concepts) count.set(concept, (count.get(concept) ?? 0) + 1);
  const times = new Map<string, number>();
  for (const { sentences } of passages)
    for (const { text } of sentences) times.set(text, (times.get(text) ?? 0) + 1);
  return {
    passages,
    repeated: (sentence) => times.get(sentence) ?? 0,
    weight: (concept) => Math.log(1 + passages.length / (count.get(concept) ?? 0.5)),
  };
});

export interface Found {
  passage: Passage;
  /** The sentence that fits best, and the others of the text after it. */
  best: string;
  sentences: readonly string[];
  /** "Do not start if": the condition itself, and not a fact that follows it. */
  isCondition: boolean;
  /** For the order, and to see whether a second passage fits as well. */
  rank: number;
  /** That one, and those next to it that belong to it, in their order. */
  text: string;
  /** Which of the concepts the passage has. */
  covered: ReadonlySet<string>;
  /** How much of what was asked it covers, from 0 to 1. */
  share: number;
}

/** A sentence that needs the one before it, or limits it. */
const goesOn =
  /^(It|They|This|That|These|Its|He|But|However|Ask|Only|The 2023 regulations set it|A business name|A general|Under the Act|In the|Neither|The (penalty|later|two higher|lowest|other|fee|guide|page|employer|NUPRC guide|PDF guide|Word edition))\b/;

/**
 * The passages that have the concepts, the best first. `routes` limits the search, and between two
 * that fit alike the words that named the route decide: "Category D", "tanker". The other words of
 * the question, `hints`, count a little. `focus` is what "which" asks for: "which portal".
 */
export function search(
  data: SiteData,
  asked: readonly string[],
  routes: readonly Route[],
  names: readonly string[],
  hints: readonly string[],
  focus?: RegExp,
): Found[] {
  const { passages, repeated, weight } = library(data);
  const wanted = unique(asked);
  const every = unique([...asked, ...names]);
  const sizeOf = (concepts: ReadonlySet<string>, of: readonly string[]) =>
    of.reduce((sum, concept) => sum + (concepts.has(concept) ? weight(concept) : 0), 0);
  const total = sizeOf(new Set(wanted), wanted);
  const totalOfAll = sizeOf(new Set(every), every);
  if (!total) return [];
  return passages
    .filter(({ route }) => !routes.length || routes.includes(route))
    .flatMap((passage) => {
      const share = sizeOf(passage.concepts, wanted) / total;
      const sizes = passage.sentences.map(({ text, concepts }) =>
        sizeOf(concepts, wanted) ? sizeOf(concepts, every) + (focus?.test(text) ? total : 0) : 0,
      );
      const top = Math.max(0, ...sizes);
      if (share < 0.5 || !top) return [];
      const at = sizes.indexOf(top);
      return {
        passage,
        best: passage.sentences[at]?.text ?? '',
        sentences: passage.sentences
          .flatMap(({ text }, index) => (sizes[index] ? [{ text, size: sizes[index] }] : []))
          .filter(({ size }) => size >= top * 0.75)
          .sort((a, b) => b.size - a.size)
          .map(({ text }) => text),
        isCondition: passage.kind === 'risk' && at === 0,
        text: around(passage, sizes, at, wanted),
        covered: new Set(every.filter((concept) => passage.concepts.has(concept))),
        share,
        // What one sentence says counts more than words from all over a paragraph.
        // A permit says what is allowed, and the steps only what is wise. What a title names is what
        // the whole text is about.
        rank:
          share +
          0.02 * hints.filter((concept) => passage.concepts.has(concept)).length +
          top / totalOfAll +
          (sizeOf(passage.sentences[at]?.concepts ?? new Set(), wanted) === total ? 0.3 : 0) +
          { permit: 0.1, step: 0, risk: 0, cost: -0.15 }[passage.kind] +
          (routes.length === 1
            ? 0
            : 0.1 * Math.min(3, repeated(passage.sentences[at]?.text ?? ''))) +
          (0.3 * sizeOf(conceptsIn(passage.part), wanted)) / total,
      };
    })
    .sort((a, b) => b.rank - a.rank);
}

export interface Penalty {
  route: Route;
  part: string;
  /** The act and its penalty. A sentence such as "Building without it" has the one before it. */
  text: string;
  concepts: ReadonlySet<string>;
  cites: Cites;
}

const isPenalty = /\bpenal(ty|ties|ise)\b|\boffence\b/i;

/** Every penalty in the texts, with the act that it is for. */
export const penaltiesIn = oncePer((data: SiteData): readonly Penalty[] =>
  library(data).passages.flatMap(({ route, part, kind, sentences, cites }) =>
    sentences.flatMap(({ text }, at) => {
      if (kind === 'cost' || !isPenalty.test(text)) return [];
      const next = sentences[at + 1]?.text ?? '';
      const [before = '', after] = [sentences[at - 1]?.text, /^Under the Act/.test(next)];
      if (/^Under the Act/.test(text) && isPenalty.test(before)) return [];
      // "Without it" in the text of a permit is without that permit, which the title names.
      const isOpen = kind === 'risk' || /^(It|The penalt(y|ies)) /.test(text);
      const full = [isOpen ? before : '', text, after ? next : ''].filter(Boolean).join(' ');
      return [
        {
          route,
          part,
          text: full,
          concepts: conceptsIn(`${full} ${kind === 'permit' ? part : ''}`),
          cites: cites.length ? cites : namedIn(route, full),
        },
      ];
    }),
  ),
);

/** The best sentence, those that fit about as well or have what it lacks, and what goes with them. */
function around(
  { sentences, part }: Passage,
  sizes: readonly number[],
  best: number,
  wanted: readonly string[],
): string {
  const kept = new Set<number>();
  const top = sizes[best] as number;
  const missing = new Set(wanted);
  for (const concept of conceptsIn(part)) missing.delete(concept);
  const keep = (at: number) => {
    let first = at;
    while (first > 0 && goesOn.test(sentences[first]?.text ?? '')) first--;
    let last = at;
    while (last < at + 3 && goesOn.test(sentences[last + 1]?.text ?? '')) last++;
    for (let index = first; index <= last; index++) {
      kept.add(index);
      for (const concept of sentences[index]?.concepts ?? []) missing.delete(concept);
    }
  };
  keep(best);
  const limits = wanted.filter((concept) => concept.startsWith('in '));
  sizes.forEach((size, at) => {
    const isLimit = limits.some((concept) => sentences[at]?.concepts.has(concept));
    if (size >= top * 0.75 || isLimit) keep(at);
  });
  sentences.forEach(({ concepts }, at) => {
    if ([...missing].some((concept) => concepts.has(concept))) keep(at);
  });
  return [...kept]
    .sort((a, b) => a - b)
    .map((index) => sentences[index]?.text)
    .join(' ');
}

/** The sources of a passage: those of its permit, or those that its words name. */
export const citesOf = ({ passage, text }: Found): Cites =>
  passage.cites.length ? passage.cites : namedIn(passage.route, text);
