// Everything the assistant knows by name. Built once for a dataset, from its records. Nothing here
// names a measure, an asset or a route: a new record with aliases can be asked about at once.
import type { Measure } from '../../shared/measures.ts';
import type { SiteData } from '../../shared/types.ts';
import type { Entry, Lexicon, Match, Question } from '../contract.ts';
import { applySynonyms, synonymWords } from '../normalise/synonyms.ts';
import { tokenise } from '../normalise/tokenise.ts';
import { listBodies } from './bodies.ts';
import { commonWords, otherNames } from './common-words.ts';
import { rootOf } from './roots.ts';
import { closestWords, Vocabulary } from './spelling.ts';
import {
  correctableFillers,
  ignorableWords,
  openingWords,
  operationWords,
  statusWords,
  timeWords,
} from './words.ts';

type Kind = Entry['kind'];

/**
 * Names of these kinds are ordinary words, so "refinery" also finds "Refineries". The others are
 * proper names: "river" is not Rivers State.
 */
const commonNames: ReadonlySet<Kind> = new Set([
  'measure',
  'table',
  'layer',
  'route',
  'term',
  'guide',
  'event',
  'topic',
]);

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
    if (!entries.some(({ kind, id }) => kind === entry.kind && id === entry.id))
      entries.push(entry);
    const lengths = this.#lengths.get(first) ?? new Set();
    this.#lengths.set(first, lengths.add(words.length));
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
  const entries = new Map<Kind, Entry[]>();
  const shown = new Map(extraWords.map((word) => [word.toLowerCase(), word]));

  for (const { kind, id, text, by } of namesIn(data, measures, bodies.values())) {
    const tokens = applySynonyms(tokenise(text));
    const words = tokens.map((token) => token.text);
    const entry: Entry = { kind, id, words, by };
    exact.add(words, entry);
    if (commonNames.has(kind)) byRoot.add(words.map(rootOf), entry);
    const list = entries.get(kind) ?? [];
    entries.set(kind, list);
    list.push(entry);
    for (const { text: word, surface } of tokens)
      if (!shown.has(word)) shown.set(word, asShown(word, surface, kind));
  }

  // What a misspelt word may stand for. Words that change nothing are left out, see words.ts.
  const targets = [...shown.keys(), ...timeWords, ...operationWords, ...statusWords];
  const vocabulary = new Vocabulary([
    ...targets.filter((word) => !ignorableWords.has(word)),
    ...correctableFillers,
  ]);
  const known = new Set([
    ...targets,
    ...synonymWords,
    ...correctableFillers,
    ...ignorableWords,
    ...openingWords,
    ...commonWords,
    ...otherNames,
    ...wordsInTexts(data),
  ]);

  return {
    bodies,
    entries: (kind) => entries.get(kind) ?? [],
    find: (question, kinds) => find(question, new Set(kinds)),
    isKnown: (word) =>
      word.length < 4 || !/^\p{L}+$/u.test(word) || basesOf(word).some((base) => known.has(base)),
    closest: (word) => closestWords(word, vocabulary),
    display: (word) => shown.get(word) ?? word,
  };

  function find({ tokens }: Question, kinds: ReadonlySet<Kind>): Match[] {
    const words = tokens.map((token) => token.text);
    const roots = words.map(rootOf);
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
    aliases: readonly string[] = [],
  ): Generator<Name> {
    for (const text of own) {
      yield { kind, id, text, by: 'name' };
      const short = text.replace(/\s*\([^()]*\)/g, '').trim();
      if (short && short !== text) yield { kind, id, text: short, by: 'name' };
    }
    for (const text of aliases) yield { kind, id, text, by: 'alias' };
  }
  for (const { id, name, shortName, aliases } of measures) {
    yield* names('measure', id, [name, shortName], aliases);
    yield { kind: 'measure', id, text: id, by: 'id' };
  }
  for (const { id, title, shortTitle, aliases } of data.tables)
    yield* names('table', id, [title, shortTitle], aliases);
  for (const { id, name, aliases } of data.assets) yield* names('asset', id, [name], aliases);
  for (const { id, label, singular } of data.layers) yield* names('layer', id, [label, singular]);
  for (const { id, name, aliases } of data.routes) yield* names('route', id, [name], aliases);
  for (const { id, name, aliases } of bodies) {
    yield* names('body', id, [name], aliases);
    yield { kind: 'body', id, text: id, by: 'id' };
  }
  for (const { id, term, aliases } of data.glossary) yield* names('term', id, [term], aliases);
  for (const { id, title } of data.guide) yield* names('guide', id, [title]);
  for (const { id, title } of data.calendar) yield* names('event', id, [title]);
  for (const { id, name } of data.blocks) yield* names('block', id, [name]);
  for (const { id, name, boundaryName, aliases } of data.states)
    yield* names('state', id, [name, boundaryName], aliases);
  for (const { id, label, aliases } of data.topics) yield* names('topic', id, [label], aliases);
}

/** Acronyms and proper names keep their capitals. Other words lose the one of a first word. */
function asShown(word: string, surface: string, kind: Kind): string {
  if (surface.toLowerCase() !== word) return word;
  return /\p{Lu}.*\p{Lu}/u.test(surface) || !commonNames.has(kind) ? surface : word;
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
function wordsInTexts(data: SiteData): Set<string> {
  const texts = [
    ...data.series.map((item) => item.description),
    ...data.tables.flatMap((item) => [item.description, ...item.notes]),
    ...data.assets.map((item) => item.description),
    ...data.glossary.flatMap((item) => [item.definition, item.example ?? '']),
    ...data.guide.flatMap((item) => [item.summary, ...item.paragraphs.map(({ text }) => text)]),
    ...data.calendar.map((item) => item.text),
    ...data.topics.map((item) => item.reason),
    ...data.routes.flatMap((item) => [
      item.promise,
      item.costNote,
      ...item.steps.map(({ text }) => text),
      ...item.permits.map(({ text }) => text),
      ...item.costs.map(({ label }) => label),
    ]),
  ];
  return new Set(
    texts
      .join(' ')
      .toLowerCase()
      .match(/[a-z]{4,}/g),
  );
}
