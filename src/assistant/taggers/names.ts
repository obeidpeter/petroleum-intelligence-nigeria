import type { Entry, Match, Question } from '../contract.ts';
import { isCommonKind } from '../lexicon/index.ts';
import { unique } from '../../shared/unique.ts';

export interface NamedPlace<Kind extends Entry['kind']> {
  kind: Kind;
  /** More than one when several records of this kind have the name. */
  ids: string[];
  start: number;
  end: number;
  options: { confidence: number; transparent?: true };
}

/**
 * The longest names of each kind at each place, from what the lexicon found. A name can be found
 * once for every kind that has it: "CNG" is a layer of the map and a glossary term.
 */
export function longestNames<Kind extends Entry['kind']>(
  matches: readonly Match[],
  kinds: readonly Kind[],
): NamedPlace<Kind>[] {
  /** "Bonny Light" and "sweet crude" stand side by side, so nothing here is "light sweet crude". */
  const isTwoNames = ({ start, end, entries }: Match, kind: Kind) =>
    matches.some(
      (one) =>
        one.start < start &&
        start < one.end &&
        one.entries.some((entry) => entry.kind === kind) &&
        matches.some(
          (other) =>
            other.start === one.end &&
            other.end === end &&
            other.entries.some(({ id }) => entries.some((entry) => entry.id === id)),
        ),
    );
  return kinds.flatMap((kind) => {
    const found: NamedPlace<Kind>[] = [];
    for (const match of matches) {
      const { start, end, entries } = match;
      const own = entries.filter((entry) => entry.kind === kind);
      if (!own.length || found.some((item) => item.start < end && start < item.end)) continue;
      if (isTwoNames(match, kind)) continue;
      const named = own.filter((entry) => entry.by !== 'id');
      found.push({
        kind,
        ids: unique((named.length ? named : own).map((entry) => entry.id)),
        start,
        end,
        options: {
          confidence: named.length ? 1 : 0.4,
          ...(isCommonKind(kind) ? { transparent: true } : {}),
        },
      });
    }
    return found;
  });
}

/** Whether one of these words stands right before a token, in the same part of the sentence. */
export const follows = ({ tokens }: Question, at: number, words: RegExp): boolean =>
  !/[,.;:?!]/.test(tokens[at]?.gap ?? '') && words.test(tokens[at - 1]?.text ?? '');
