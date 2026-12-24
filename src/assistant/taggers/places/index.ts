// Finds places that are no record on the map: states, towns, zones, the Niger Delta, the north and
// the south, and other countries.
import { oncePer } from '../../../shared/once.ts';
import type { Context, PlaceValue, Question, Span, Tagger } from '../../contract.ts';
import { splitName } from '../../lexicon/names.ts';
import { ambiguousStates, ambiguousTowns, otherCountries, regions } from '../../lexicon/places.ts';
import { nameChecker } from '../../lexicon/senses.ts';
import { townsOf } from '../../lexicon/towns.ts';
import { hasOrdinaryCapitals } from '../../normalise/capitals.ts';
import { follows, longestNames } from '../names.ts';
import { range, spanOf } from '../span.ts';

/** What stands in the text, and the place. A place can have several names. */
interface Named {
  start: number;
  end: number;
  value: PlaceValue;
}

const placeTag: Tagger = {
  tag(question, context) {
    const isName = nameChecker(question);
    const found = [...namedStates(question, context), ...otherPlaces(question, context)]
      .filter(isName)
      .sort((a, b) => b.end - b.start - (a.end - a.start) || a.start - b.start);
    const spans: Span[] = [];
    for (const { start, end, value } of abroad(question, found))
      if (!spans.some((span) => span.start < end && start < span.end))
        spans.push(spanOf(question, 'place', range(start, end), value));
    return spans;
  },
};
export default placeTag;

const inPlace = /^(in|for|from|of|near|at|to|across|around|on|within|inside|outside)$/;
const quantifiers = /^(a|an|the|which|what|many|other|these|those|do|does|all|some)$/;

function namedStates(question: Question, { lexicon }: Context): Named[] {
  const states = longestNames(lexicon.find(question, ['state']), ['state']);
  const kinds = lexicon.find(question, ['layer', 'route']);
  /** "Delta and Bayelsa": one state beside another. */
  const isBesideState = (start: number, end: number) =>
    states.some(
      (other) =>
        (other.start === end + 1 && /^(and|or|versus)$/.test(question.tokens[end]?.text ?? '')) ||
        (other.end === start - 1 &&
          /^(and|or|versus)$/.test(question.tokens[start - 1]?.text ?? '')),
    );
  return states.flatMap(({ ids, start, end }): Named[] => {
    const [id] = ids;
    const isNamed = /^states?$/.test(question.tokens[end]?.text ?? '');
    const word = end - start === 1 ? question.tokens[start]?.text : undefined;
    const isPlace =
      isNamed ||
      word === undefined ||
      !isDoubtful(question, start) ||
      hasSign(question, start) ||
      (word !== 'imo' &&
        (isBesideState(start, end) ||
          // "Delta refineries", but not "which rivers do pipelines cross".
          (!follows(question, start, quantifiers) && kinds.some((kind) => kind.start === end))));
    if (id === undefined || !isPlace) return [];
    return [{ start, end: isNamed ? end + 1 : end, value: { kind: 'state', id, states: [id] } }];
  });
}

/** A name that is an ordinary word as well: "delta", or "IMO", which regulates ships. */
function isDoubtful({ tokens }: Question, at: number): boolean {
  const { text = '', surface = '' } = tokens[at] ?? {};
  return ambiguousStates.has(text) || (surface === 'IMO' && hasOrdinaryCapitals(tokens));
}

/** "In delta" and "oil in Delta" are the state. "The delta between June and July" is not. */
function hasSign(question: Question, at: number): boolean {
  const { tokens } = question;
  const token = tokens[at];
  if (!token) return false;
  if (tokens.length === 1 || follows(question, at, inPlace)) return true;
  const startsSentence = at === 0 || /[.;?!]/.test(token.gap);
  return (
    token.surface !== 'IMO' &&
    token.capitalised &&
    !startsSentence &&
    !follows(question, at, /^(a|the)$/) &&
    hasOrdinaryCapitals(tokens)
  );
}

interface Name {
  words: readonly string[];
  value: PlaceValue;
  /** Only a name after "the": "the north". */
  needsThe: boolean;
}

/** Towns, zones, regions and other countries by their first word. */
const otherNames = oncePer(({ data }: Context) => {
  const byFirst = new Map<string, Name[]>();
  const add = (names: readonly (string | readonly string[])[], value: PlaceValue) => {
    for (const name of names) {
      const all = typeof name === 'string' ? splitName(name) : name;
      const needsThe = all[0] === 'the';
      const words = needsThe ? all.slice(1) : all;
      const [first = ''] = words;
      byFirst.set(first, [...(byFirst.get(first) ?? []), { words, value, needsThe }]);
    }
  };
  for (const { id, names, states } of townsOf(data).values())
    add(names, { kind: 'town', id, states });
  const zones = new Set(data.states.map(({ zone }) => zone));
  for (const id of zones) {
    const joined = id.replace('-', '');
    const forms = [id, joined, ...(/(ea|we)st$/.test(id) ? [`${id}ern`, `${joined}ern`] : [])];
    add(
      forms.flatMap((form) => [form, `${form} zone`, `${form} region`, `${form} states`]),
      { kind: 'zone', id, states: statesIn(data, id) },
    );
  }
  for (const { id, names, states, zones: start } of regions)
    add(names, { kind: 'region', id, states: states ?? statesIn(data, start ?? id) });
  for (const [id, names] of Object.entries(otherCountries))
    add([id, ...names], { kind: 'country', id, states: [] });
  return byFirst;
});

const statesIn = ({ states }: Context['data'], zone: string) =>
  states.filter((state) => state.zone.startsWith(zone)).map(({ id }) => id);

function otherPlaces(question: Question, context: Context): Named[] {
  const { tokens } = question;
  const names = otherNames(context);
  /** Some words are a place only with a sign that they are one. */
  const isPlace = (word: string, start: number) =>
    word === 'delta'
      ? isNigerDelta(question, start)
      : !ambiguousTowns.has(word) || hasSign(question, start);
  return tokens.flatMap(({ text }, start): Named[] => {
    if (text === 'us') return isAmerica(question, start) ? [unitedStates(start)] : [];
    return (names.get(text) ?? [])
      .filter(
        ({ words, needsThe }) =>
          words.every((word, index) => tokens[start + index]?.text === word) &&
          (!needsThe || follows(question, start, /^the$/)) &&
          (words.length > 1 || isPlace(text, start)),
      )
      .map(({ words, value }) => ({ start, end: start + words.length, value }));
  });
}

/** "Spills in the delta", but not "the delta in output" or "in the delta between June and July". */
const isNigerDelta = (question: Question, at: number): boolean =>
  inPlace.test(question.tokens[at - 2]?.text ?? '') &&
  !/^(between|for|in|of|from|on)$/.test(question.tokens[at + 1]?.text ?? '');

const unitedStates = (start: number): Named => ({
  start,
  end: start + 1,
  value: { kind: 'country', id: 'united-states', states: [] },
});

/** "US" among words in small letters, "the us" and "in us". Any other "us" is the pronoun. */
const isAmerica = (question: Question, at: number): boolean =>
  follows(question, at, /^(the|in)$/) ||
  (/^U\.?S\.?$/.test(question.tokens[at]?.surface ?? '') && hasOrdinaryCapitals(question.tokens));

const trade =
  /^(export|import)(s|ed|ing)?$|^(smuggl(e|es|ed|ing)|borders?|neighbou?r(s|ing)?|abroad)$/;
const continents = new Set(['africa', 'asia', 'europe', 'south-america']);

/**
 * "Niger" and "Benin" are a state and a city here, and countries next door. They are countries
 * beside another country, and where a question speaks of trade: "petrol exports to Niger".
 */
function abroad({ tokens }: Question, found: readonly Named[]): Named[] {
  const isAbroad =
    tokens.some(({ text }) => trade.test(text)) ||
    // "Does Niger buy petrol from Nigeria" names two countries.
    tokens.some(
      ({ text }, at) => text === 'nigeria' && /^(from|to|with)$/.test(tokens[at - 1]?.text ?? ''),
    ) ||
    found.some(({ value }) => value.kind === 'country' && !continents.has(value.id));
  return found.map((item) => {
    const word = item.end - item.start === 1 ? tokens[item.start]?.text : undefined;
    if (!isAbroad || (word !== 'niger' && word !== 'benin')) return item;
    return { ...item, value: { kind: 'country', id: `${word}-republic`, states: [] } };
  });
}
