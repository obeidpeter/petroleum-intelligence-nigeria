// Everything the assistant knows by name. Built once for a dataset, from its records. Nothing here
// names a measure, an asset or a route: a new record with aliases can be asked about at once. The
// kinds of record come from src/shared/kinds.ts, so a new kind is known here as well.
import { allKinds, namedKinds, recordsOf } from '../../shared/kinds.ts';
import type { Measure } from '../../shared/measures.ts';
import { oncePer } from '../../shared/once.ts';
import type { SiteData } from '../../shared/types.ts';
import type { Entry, Lexicon, Match, Question } from '../contract.ts';
import { synonymWords } from '../normalise/synonyms.ts';
import { listBodies } from './bodies.ts';
import { commonWords, firstNames, otherNames } from './common-words.ts';
import { fillerWords } from './filler.ts';
import { asDigit, blockForms, bodyForms } from './forms.ts';
import { readName, splitName } from './names.ts';
import { countryWords, stateForms } from './places.ts';
import { rootOf } from './roots.ts';
import { closestWords, Vocabulary } from './spelling.ts';
import { townsOf } from './towns.ts';
import { correctableFillers, operationWords, smallWords, statusWords, timeWords } from './words.ts';

type Kind = Entry['kind'];

/** Whether the names of a kind are ordinary words, see NamedKind.isCommon. A body has a name. */
export const isCommonKind = (kind: Kind): boolean => kind !== 'body' && namedKinds[kind].isCommon;

interface Name {
  kind: Kind;
  id: string;
  text: string;
  by: Entry['by'];
}

/** Names with their entries, and the lengths in words of the names that start with a word. */
class Phrases {
  readonly #entries = new Map<string, Entry[]>();
  readonly #lengths = new Map<string, Set<number>>();

  add(words: readonly string[], entry: Entry) {
    const [first] = words;
    if (first === undefined) return;
    const key = words.join(' ');
    const entries = this.#entries.get(key) ?? [];
    this.#entries.set(key, entries);
    const known = entries.findIndex(({ kind, id }) => kind === entry.kind && id === entry.id);
    if (known < 0) entries.push(entry);
    else if (entries[known]?.by === 'id') entries[known] = entry;
    const lengths = this.#lengths.get(first) ?? new Set();
    this.#lengths.set(first, lengths.add(words.length));
  }

  /** The records with exactly this name. */
  named(words: readonly string[]): readonly Entry[] {
    return this.#entries.get(words.join(' ')) ?? [];
  }

  /** Every name that starts at this word, by its length. */
  startingAt(words: readonly string[], start: number): [length: number, entries: Entry[]][] {
    return [...(this.#lengths.get(words[start] ?? '') ?? [])].flatMap((length) => {
      const entries = this.#entries.get(words.slice(start, start + length).join(' '));
      return entries && start + length <= words.length ? [[length, entries]] : [];
    });
  }
}

/**
 * `extraWords` are the words that taggers and intents know, written as they should be shown.
 */
export function buildLexicon(
  data: SiteData,
  measures: readonly Measure[],
  extraWords: readonly string[] = [],
): Lexicon {
  const bodies = listBodies(data);
  const exact = new Phrases();
  const byRoot = new Phrases();
  const byNumber = new Phrases();
  const entries = new Map<Kind, Entry[]>();
  const shown = new Map(extraWords.map((word) => [word.toLowerCase(), word]));

  for (const { kind, id, text, by } of namesIn(data, measures, bodies.values())) {
    const tokens = readName(text);
    const words = tokens.map((token) => token.text);
    const entry: Entry = { kind, id, words, by };
    exact.add(words, entry);
    if (isCommonKind(kind)) byRoot.add(words.map(rootOf), entry);
    if (kind === 'asset' && words.some((word) => /^\d$/.test(asDigit(word))))
      byNumber.add(words.map(asDigit), entry);
    const list = entries.get(kind) ?? [];
    entries.set(kind, list);
    list.push(entry);
    for (const { text: word, surface } of tokens)
      if (!shown.has(word)) shown.set(word, asShown(word, surface, kind));
  }
  // Other forms of these names. They have the same words, or a number such as "2A139", so a
  // misspelt word is not compared with them. The short form of a body never takes a name from a map
  // record or from another body: "Dangote" is the refinery.
  const addForms = (kind: Kind, id: string, forms: readonly string[]) => {
    for (const words of forms.map(splitName)) exact.add(words, { kind, id, words, by: 'alias' });
  };
  for (const [id, forms] of Object.entries(stateForms))
    if (data.states.some((state) => state.id === id)) addForms('state', id, forms);
  for (const { id, name } of data.blocks) addForms('block', id, blockForms(name));
  for (const { id, name } of bodies.values())
    for (const form of bodyForms(id, name)) {
      const words = splitName(form);
      const isTaken = exact
        .named(words)
        .some(
          ({ kind, id: other, by }) =>
            kind === 'asset' || (kind === 'body' && other !== id && by !== 'id'),
        );
      if (!isTaken) exact.add(words, { kind: 'body', id, words, by: 'alias' });
    }

  // What a misspelt word may stand for. Words that change nothing are left out, see words.ts.
  const targets = [...shown.keys(), ...timeWords, ...operationWords, ...statusWords];
  const vocabulary = new Vocabulary([
    ...targets.filter((word) => !smallWords.has(word)),
    ...correctableFillers,
  ]);
  const known = new Set([
    ...targets,
    ...synonymWords,
    ...correctableFillers,
    ...smallWords,
    ...fillerWords,
    ...commonWords,
    ...firstNames,
    ...otherNames,
    ...countryWords,
    ...[...townsOf(data).values()].flatMap(({ names }) => names.flat()),
  ]);
  // Few questions have a word that is not known by now, so the texts are read when one does.
  const inTexts = oncePer(wordsInTexts);

  return {
    bodies,
    entries: (kind) => entries.get(kind) ?? [],
    find: (question, kinds) => find(question, new Set(kinds)),
    isKnown(word) {
      if (word.length < 4 || !/^\p{L}+$/u.test(word)) return true;
      const bases = basesOf(word);
      return bases.some((base) => known.has(base)) || bases.some((base) => inTexts(data).has(base));
    },
    closest: (word) => closestWords(word, vocabulary),
    display: (word) => shown.get(word) ?? word,
  };

  function find({ tokens }: Question, kinds: ReadonlySet<Kind>): Match[] {
    const words = tokens.map((token) => token.text);
    const roots = words.map(rootOf);
    // "One of them" is no number.
    const numbers = words.map((word, at) =>
      word === 'one' && words[at + 1] === 'of' ? word : asDigit(word),
    );
    const matches: Match[] = [];
    for (let start = 0; start < tokens.length; start++) {
      const found = new Map<number, Entry[]>();
      const collect = (phrases: Phrases, list: readonly string[]) => {
        for (const [length, all] of phrases.startingAt(list, start)) {
          const known = found.get(length) ?? [];
          // An exact name of a kind leaves no room for a similar one.
          const taken = new Set(known.map((entry) => entry.kind));
          const added = all.filter(({ kind }) => kinds.has(kind) && !taken.has(kind));
          if (added.length) found.set(length, [...known, ...added]);
        }
      };
      collect(exact, words);
      collect(byRoot, roots);
      collect(byNumber, numbers);
      for (const [length, all] of found) matches.push({ start, end: start + length, entries: all });
    }
    return matches.sort((a, b) => b.end - b.start - (a.end - a.start) || a.start - b.start);
  }
}

/** Every name in the data. A name with a part in brackets is also known without it. */
function* namesIn(
  data: SiteData,
  measures: readonly Measure[],
  bodies: Iterable<{ id: string; name: string; aliases: readonly string[] }>,
): Generator<Name> {
  function* names(
    kind: Kind,
    id: string,
    own: readonly string[],
    aliases: readonly string[],
  ): Generator<Name> {
    for (const text of new Set(own)) {
      yield { kind, id, text, by: 'name' };
      const short = text.replace(/\s*\([^()]*\)/g, '').trim();
      if (short && short !== text)
        yield { kind, id, text: short, by: kind === 'asset' ? 'short' : 'name' };
    }
    for (const text of aliases) yield { kind, id, text, by: 'alias' };
  }
  for (const { id, name, shortName, aliases } of measures) {
    yield* names('measure', id, [name, shortName], aliases);
    yield { kind: 'measure', id, text: id, by: 'id' };
  }
  for (const [kind] of allKinds)
    if (kind !== 'measure')
      for (const { id, names: own, aliases } of recordsOf(data, kind))
        yield* names(kind, id, own, aliases);
  for (const { id, name, aliases } of bodies) {
    yield* names('body', id, [name], aliases);
    yield { kind: 'body', id, text: id, by: 'id' };
  }
}

/** Acronyms and proper names keep their capitals. Other words lose the one of a first word. */
function asShown(word: string, surface: string, kind: Kind): string {
  if (surface.toLowerCase() !== word) return word;
  return /\p{Lu}.*\p{Lu}/u.test(surface) || !isCommonKind(kind) ? surface : word;
}

/** A word and what is left of it without a common ending: "drilled" and "drill". */
function basesOf(word: string): string[] {
  const stem = /^(.{3,}?)(?:s|es|ed|ing|ly|er|est)$/.exec(word)?.[1];
  if (!stem) return [word];
  const single = /(.)\1$/.test(stem) ? [stem.slice(0, -1)] : [];
  return [word, rootOf(word), stem, `${stem}e`, `${stem}y`, ...single];
}

/**
 * The words in the texts of the records. They are spelt correctly, so none of them may be taken for
 * a misspelt name, and the list grows with the content by itself.
 */
const wordsInTexts = (data: SiteData): Set<string> =>
  new Set(
    allKinds
      .flatMap(([kind]) => recordsOf(data, kind).flatMap(({ texts }) => texts))
      .join(' ')
      .toLowerCase()
      .match(/[a-z]{4,}/g),
  );
