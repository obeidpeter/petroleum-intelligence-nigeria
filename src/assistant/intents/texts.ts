// The written texts of data/ as sentences with their words: the glossary, the guides and the
// calendar. Made once for the first question of a day. wording/ makes the same of the business routes.
import { oncePer } from '../../shared/once.ts';
import type { Context } from '../contract.ts';
import { splitWords, stemOf, stemsOf } from './text-words.ts';

export type TextKind = 'term' | 'guide' | 'event' | 'route';

export interface Cite {
  source: string;
  locator?: string | undefined;
}

/** A record with texts. */
export interface TextRecord {
  kind: TextKind;
  id: string;
  name: string;
  /** Which guide a section belongs to. */
  guide?: string;
  parts: readonly Part[];
}

/** A paragraph, a definition, its example, a line of a fee table or a summary, which has no sources. */
export interface Part {
  sentences: readonly string[];
  cites: readonly Cite[];
  role?: 'summary' | 'example' | 'fee';
}

/** Not the end of a sentence: "Order No. 9 of 2026", "4.30 p.m. West Africa Time". */
const shortForms = /(?:\bNo|\b[ap]\.m|\bU\.S)\.$/;

function splitSentences(text: string): string[] {
  const sentences: string[] = [];
  for (const piece of text.split(/(?<=[.?!]) (?=[\p{Lu}\d“₦])/u)) {
    const last = sentences.at(-1);
    if (last !== undefined && shortForms.test(last)) sentences.push(`${sentences.pop()} ${piece}`);
    else sentences.push(piece);
  }
  return sentences;
}

const opensWithReference =
  /^(It|They|He|This|These|Those|That|Such|Both|Its|Their|Otherwise|So|But|There|Neither|Each|Some|Two|Of the|The (other|others|order|first|second|person|same|two)|(If|When) (it|they|not|these|the)|In that|After that|For this)\b/;
/** Before "it", one of these shows that the word stands for something in the same sentence. */
const hasOwnName =
  /[,;:]|\b(if|when|that|which|who|unless|because|where|before|after|as|so|until|while|or|whether|how|for|and (it|them))\b/i;

/** "The Minister chairs it", "without one", "the same share" and "the other 13" cannot be understood without the sentence before. */
export function leansBack(sentence: string): boolean {
  if (opensWithReference.test(sentence)) return true;
  if (/^\w+ \w+ then\b|\b(also|without one|the same|the other \w+|later (is|are))\b/.test(sentence))
    return true;
  const [, before] = /^(.*?)\b(?:it|them)\b/.exec(sentence) ?? [];
  return before !== undefined && !hasOwnName.test(before);
}

/**
 * "NUPRC's documents do not agree on ..." says how sure a fact is and not what it is about. A
 * question about the documents of an applicant would find each of these sentences.
 */
const wordsOfSentence = (sentence: string): ReadonlySet<string> =>
  stemsOf(sentence.replace(/^\w+’s documents (?:also )?(?:do not agree|differ)\b/, ''));

export const partOfText = (text: string, cites: readonly Cite[]): Part => ({
  sentences: splitSentences(text),
  cites,
});

type Source = TextRecord & {
  aliases: readonly string[];
  /** What the texts next to it are about as well, so that no sentence gains by repeating it. */
  scope?: string;
};

const textsOf = ({ data }: Context): Source[] => [
  ...data.glossary.map(({ id, term, aliases, definition, example, cites }) => ({
    kind: 'term' as const,
    id,
    aliases,
    name: term,
    parts: [
      partOfText(definition, cites),
      ...(example ? [{ ...partOfText(example, cites), role: 'example' as const }] : []),
    ],
  })),
  ...data.guide.map(({ id, title, aliases = [], guide, summary, paragraphs }) => ({
    kind: 'guide' as const,
    id,
    aliases,
    guide,
    scope: guideName({ guide, name: title }, data),
    name: title,
    parts: [
      { ...partOfText(summary, []), role: 'summary' as const },
      ...paragraphs.map(({ text, cites }) => partOfText(text, cites)),
    ],
  })),
  ...data.calendar.map(({ id, title, aliases = [], text, rule, appliesTo, cites }) => ({
    kind: 'event' as const,
    id,
    aliases,
    name: title,
    parts: [partOfText(text, cites), partOfText([appliesTo, rule ?? ''].join('. '), cites)],
  })),
];

export interface Indexed extends TextRecord {
  /** The words of its title and of its other names, in order. */
  title: readonly string[];
  /** Each other name of several words. */
  others: readonly (readonly string[])[];
  /** The words of its names, and all of its words. */
  names: ReadonlySet<string>;
  /** What all sections of its guide are about, so that no sentence gains by repeating it. */
  scope: ReadonlySet<string>;
  all: ReadonlySet<string>;
  parts: readonly (Part & {
    all: ReadonlySet<string>;
    /** For each sentence its words, where its thought starts, and the words from there on. */
    stems: readonly { own: ReadonlySet<string>; from: number; whole: ReadonlySet<string> }[];
  })[];
}

export const union = (sets: readonly ReadonlySet<string>[]): Set<string> =>
  new Set(sets.flatMap((set) => [...set]));

/** What a section is about besides its title. The results of an earlier round have their own year. */
const guideName = (
  { guide, name }: Pick<TextRecord, 'guide' | 'name'>,
  data: Context['data'],
): string =>
  guide === 'licensing-round' && !/\d{4}/.test(name)
    ? `${data.blocks[0]?.round ?? ''} licensing round, bid round`
    : (guide?.replaceAll('-', ' ') ?? '');

/** Every text with its words, and how much each word counts. */
export const libraryOf = (sources: (ctx: Context) => Source[]) =>
  oncePer((ctx: Context) => {
    const found = new Map<string, number>();
    let count = 0;
    const texts = sources(ctx).map(({ aliases, parts, scope: about = '', ...record }): Indexed => {
      const title = splitWords([record.name, ...aliases].join(' ; ')).map(stemOf);
      const scope = stemsOf(about);
      const names = union([new Set(title), scope]);
      const indexed = parts.map((item) => {
        const words = item.sentences.map(wordsOfSentence);
        const starts: number[] = [];
        item.sentences.forEach((sentence, at) =>
          starts.push(at && leansBack(sentence) ? (starts[at - 1] ?? 0) : at),
        );
        const all = union(words);
        for (const stem of all) found.set(stem, (found.get(stem) ?? 0) + 1);
        count++;
        const stems = words.map((own, at) => {
          const from = starts[at] ?? at;
          return { own, from, whole: from < at ? union(words.slice(from, at + 1)) : own };
        });
        return { ...item, all, stems };
      });
      return {
        ...record,
        title,
        others: aliases
          .map((alias) => splitWords(alias).map(stemOf))
          .filter((words) => words.length > 1),
        parts: indexed,
        names,
        scope,
        all: union([names, ...indexed.map((it) => it.all)]),
      };
    });
    const weight = (stem: string) => Math.log(1 + count / (1 + (found.get(stem) ?? 0)));
    return { texts, weight };
  });

export const library = libraryOf(textsOf);
