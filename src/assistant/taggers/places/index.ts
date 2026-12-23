// Finds places that are no record on the map: states, zones, the Niger Delta and other countries.
import { oncePer } from '../../../shared/once.ts';
import type { Context, PlaceValue, Question, Span, Tagger } from '../../contract.ts';
import { wordsOf } from '../../lexicon/names.ts';
import { ambiguousStates, otherCountries, regions } from '../../lexicon/places.ts';
import { hasOrdinaryCapitals } from '../../normalise/capitals.ts';
import { follows, longestNames } from '../names.ts';
import { range, spanOf } from '../span.ts';

/** What stands in the text, and the place. A state can have several names. */
interface Named {
  start: number;
  end: number;
  value: PlaceValue;
}

const places: Tagger = {
  tag(question, context) {
    const found = [...namedStates(question, context), ...otherPlaces(question, context)].sort(
      (a, b) => b.end - b.start - (a.end - a.start) || a.start - b.start,
    );
    const spans: Span[] = [];
    for (const { start, end, value } of found)
      if (!spans.some((span) => span.start < end && start < span.end))
        spans.push(spanOf(question, 'place', range(start, end), value));
    return spans;
  },
};
export default places;

function namedStates(question: Question, { lexicon }: Context): Named[] {
  return longestNames(lexicon.find(question, ['state']), ['state']).flatMap(
    ({ ids, start, end }): Named[] => {
      const [id] = ids;
      const isNamed = /^states?$/.test(question.tokens[end]?.text ?? '');
      if (id === undefined || !(isNamed || isPlace(question, start))) return [];
      return [{ start, end: isNamed ? end + 1 : end, value: { kind: 'state', id, states: [id] } }];
    },
  );
}

/** "In delta" and "oil in Delta" are the state. "The delta between June and July" is not. */
function isPlace(question: Question, at: number): boolean {
  const token = question.tokens[at];
  if (!token || !ambiguousStates.has(token.text)) return true;
  if (follows(question, at, /^(in|for|from|of|near|at|to|across|around)$/)) return true;
  const startsSentence = at === 0 || /[.;?!]/.test(token.gap);
  return token.capitalised && !startsSentence && hasOrdinaryCapitals(question.tokens);
}

/** Zones, regions and other countries by their first word. */
const otherNames = oncePer(({ data }: Context) => {
  const byFirst = new Map<string, { words: string[]; value: PlaceValue }[]>();
  const add = (names: readonly string[], value: PlaceValue) => {
    for (const name of names) {
      const words = wordsOf(name);
      const [first = ''] = words;
      byFirst.set(first, [...(byFirst.get(first) ?? []), { words, value }]);
    }
  };
  for (const id of new Set(data.states.map(({ zone }) => zone))) {
    const states = data.states.filter(({ zone }) => zone === id).map((state) => state.id);
    const joined = id.replace('-', '');
    add([id, `${id} zone`, `${id} region`, joined, `${joined} zone`], { kind: 'zone', id, states });
  }
  for (const { id, names, states } of regions) add(names, { kind: 'region', id, states });
  for (const [id, names] of Object.entries(otherCountries))
    add([id, ...names], { kind: 'country', id, states: [] });
  return byFirst;
});

function otherPlaces(question: Question, context: Context): Named[] {
  const { tokens } = question;
  const names = otherNames(context);
  return tokens.flatMap(({ text }, start): Named[] => {
    if (text === 'us') return isAmerica(question, start) ? [unitedStates(start)] : [];
    return (names.get(text) ?? [])
      .filter(({ words }) => words.every((word, index) => tokens[start + index]?.text === word))
      .map(({ words, value }) => ({ start, end: start + words.length, value }));
  });
}

const unitedStates = (start: number): Named => ({
  start,
  end: start + 1,
  value: { kind: 'country', id: 'united-states', states: [] },
});

/** "US" among words in small letters, "the us" and "in us". Any other "us" is the pronoun. */
const isAmerica = (question: Question, at: number): boolean =>
  follows(question, at, /^(the|in)$/) ||
  (/^U\.?S\.?$/.test(question.tokens[at]?.surface ?? '') && hasOrdinaryCapitals(question.tokens));
