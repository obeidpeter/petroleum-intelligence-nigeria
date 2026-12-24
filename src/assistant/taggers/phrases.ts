// Finds phrases that a tagger lists as data. A list has one line for each meaning:
//   'thank you very? much?'   a word with "?" may be missing
//   'go|goes up'              one of these words
import type { Question } from '../contract.ts';
import { unique } from '../../shared/unique.ts';

export interface Phrase<Meaning> {
  /** The index after the last word. */
  end: number;
  meaning: Meaning;
}

export interface PhraseList<Meaning> {
  /** The longest phrase that starts at a word. `fits` may refuse one, and a shorter one is tried. */
  find(
    q: Question,
    at: number,
    fits?: (phrase: Phrase<Meaning>) => boolean,
  ): Phrase<Meaning> | undefined;
  /** Every word in the list, for the spelling. */
  words: readonly string[];
}

/** A comma or a full stop does not stand inside a phrase. A hyphen or a slash may. */
export const breaks = (gap: string): boolean => /[,.;:?!()]/.test(gap);

export function phraseList<Meaning>(
  lines: readonly (readonly [text: string, meaning: Meaning])[],
): PhraseList<Meaning> {
  const byFirst = new Map<string, { words: string[]; meaning: Meaning }[]>();
  for (const [text, meaning] of lines)
    for (const words of variants(text.split(' '))) {
      const [first = ''] = words;
      byFirst.set(first, [...(byFirst.get(first) ?? []), { words, meaning }]);
    }
  for (const list of byFirst.values()) list.sort((a, b) => b.words.length - a.words.length);

  return {
    words: unique(lines.flatMap(([text]) => text.match(/[^\s|?]+/g) ?? [])),
    find({ tokens }, at, fits = () => true) {
      const fitting = byFirst.get(tokens[at]?.text ?? '') ?? [];
      for (const { words, meaning } of fitting) {
        const phrase = { end: at + words.length, meaning };
        const isThere = words.every((word, index) => {
          const token = tokens[at + index];
          return token?.text === word && (index === 0 || !breaks(token.gap));
        });
        if (isThere && fits(phrase)) return phrase;
      }
      return undefined;
    },
  };
}

/** Every phrase of a list in a question, from its start to its end. They do not overlap. */
export function allPhrases<Meaning>(
  list: PhraseList<Meaning>,
  q: Question,
): (Phrase<Meaning> & { start: number })[] {
  const found = [];
  for (let at = 0; at < q.tokens.length;) {
    const phrase = list.find(q, at);
    if (phrase) found.push({ ...phrase, start: at });
    at = phrase?.end ?? at + 1;
  }
  return found;
}

/** Every way to say a phrase. */
function variants([part, ...rest]: readonly string[]): string[][] {
  if (part === undefined) return [[]];
  const isOptional = part.endsWith('?');
  const words = (isOptional ? part.slice(0, -1) : part).split('|');
  const after = variants(rest);
  return [
    ...words.flatMap((word) => after.map((more) => [word, ...more])),
    ...(isOptional ? after : []),
  ];
}
