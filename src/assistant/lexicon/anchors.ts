// A pattern costs most when it runs for the first time, because it is compiled then. There are
// hundreds, and few fit one question. So this finds words of which a text needs at least one before
// the pattern can match: "imports" or "exports" for "gas (imports|exports)( abroad)?".

import { oncePer } from '../../shared/once.ts';

/** Any one of these has to be in the text. Undefined when the pattern asks for no word. */
type Anchors = readonly string[] | undefined;

/** The longer its shortest word, the fewer texts have one by chance. */
const isBetter = (one: readonly string[], other: Anchors): boolean =>
  !other || shortest(one) > shortest(other);
const shortest = (words: readonly string[]): number =>
  Math.min(...words.map(({ length }) => length));

/** What can stand behind a piece and make it optional: "?", "*" or "{0,2}". */
const optional = /^(?:[?*]|\{0)/;
const piece = /\\.|\[(?:\\.|[^\]\\])*\]|[a-z]+|[^]/y;
const opening = /\((?:\?(?:<?[=!]|:|<\w+>))?/y;

/** Reads the source of a regular expression for text in lower case, without the flag "i". */
export function anchorsOf(source: string): Anchors {
  let at = 0;
  const take = (pattern: RegExp): string => {
    pattern.lastIndex = at;
    const [found = ''] = pattern.exec(source) ?? [];
    at += found.length;
    return found;
  };

  /** Up to the bracket that closes it. All of the ways need a word, or there is none to look for. */
  const readWays = (): Anchors => {
    const ways: Anchors[] = [undefined];
    const add = (words: Anchors) => {
      const last = ways.length - 1;
      if (words && isBetter(words, ways[last])) ways[last] = words;
    };
    while (at < source.length && source[at] !== ')') {
      if (source[at] === '|') {
        at += 1;
        ways.push(undefined);
      } else if (source[at] === '(') {
        const start = take(opening);
        const words = readWays();
        at += 1;
        if (!start.endsWith('!') && !optional.test(source.slice(at))) add(words);
      } else {
        const text = take(piece);
        // In "months?" the last letter may be missing.
        const word = optional.test(source.slice(at)) ? text.slice(0, -1) : text;
        if (/^[a-z]{2,}$/.test(word)) add([word]);
      }
    }
    return ways.every((words) => words)
      ? [...new Set(ways.flatMap((words) => words ?? []))]
      : undefined;
  };
  return readWays();
}

const anchorsFor = oncePer(({ source }: RegExp) => anchorsOf(source));

/** False when the pattern cannot match, because a word that it needs is not in the text. */
export function mayMatch(pattern: RegExp, text: string): boolean {
  const anchors = anchorsFor(pattern);
  return !anchors || anchors.some((word) => text.includes(word));
}
