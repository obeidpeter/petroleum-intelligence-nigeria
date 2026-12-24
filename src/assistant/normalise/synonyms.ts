import type { Token } from '../contract.ts';
import { synonyms } from '../lexicon/synonyms.ts';

interface Entry {
  from: readonly string[];
  to: readonly string[];
}

/** The entries by their first word, the longest first. */
const entryLists = new Map<string, Entry[]>();
for (const [from, to] of Object.entries(synonyms)) {
  const words = from.split(' ');
  const first = words[0] as string;
  const list = entryLists.get(first) ?? [];
  list.push({ from: words, to: to.split(' ') });
  list.sort((a, b) => b.from.length - a.from.length);
  entryLists.set(first, list);
}

/** Whether some of these words have to be replaced. */
export const hasSynonym = (words: readonly string[]): boolean =>
  words.some((word, at) =>
    entryLists
      .get(word)
      ?.some(({ from }) => from.every((part, index) => words[at + index] === part)),
  );

/** Every word in the table, so that none of them is taken for a misspelt one. */
export const synonymWords: readonly string[] = Object.entries(synonyms).flatMap((entry) =>
  entry.flatMap((words) => words.split(' ')),
);

/** Replaces whole words by the words they stand for. The new tokens keep the place of the old. */
export function applySynonyms(tokens: readonly Token[]): Token[] {
  const result: Token[] = [];
  for (let at = 0; at < tokens.length;) {
    const entry = entryLists
      .get((tokens[at] as Token).text)
      ?.find((item) => entryFits(item, tokens, at));
    const old = tokens.slice(at, at + (entry?.from.length ?? 1));
    at += old.length;
    const [first, last] = [old[0], old.at(-1)] as [Token, Token];
    if (!entry) {
      result.push({ ...first, index: result.length });
      continue;
    }
    const surface = old.length > 1 ? old.map((token) => token.surface).join(' ') : first.surface;
    entry.to.forEach((text, index) =>
      result.push({
        ...first,
        index: result.length,
        text,
        surface,
        end: last.end,
        gap: index ? '' : first.gap,
        possessive: last.possessive && index === entry.to.length - 1,
      }),
    );
  }
  return result;
}

/** No comma or full stop may stand between the words of one entry. */
const entryFits = ({ from }: Entry, tokens: readonly Token[], at: number) =>
  from.every((word, index) => {
    const token = tokens[at + index];
    return token?.text === word && (index === 0 || !/[,.;:?!]/.test(token.gap));
  });
