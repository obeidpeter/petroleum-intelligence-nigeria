// What a question asks about a map record that it names. Words that belong to no such request have
// to stand in the record itself: "is it on the national grid" is answered by the sentence that
// speaks of the grid. A word that is nowhere is one that the record does not answer.
import type { Reader } from '../phrases.ts';
import { isJoint, isTold, matters, patternOf, type Asset } from './facts.ts';
import { indexesOf } from '../../taggers/span.ts';

export type Facet = 'location' | 'status' | 'operator' | 'capacity' | 'dates' | 'details';

export type Request = ReturnType<typeof readRequest>;

// For "~" and the letters see phrases.ts: A is a map record, B a company and P a place.
export const requests = {
  who: 'who~|(which|what) (company|firm|operator|owner)s?',
  /** "Is it run by Shell" is answered by who runs it. */
  runs: '(run|~ed|held) by \\w+|(does|do|did|is) [Ba-z]\\w*( still)? (run|own|operat|manag)~|operat(ors?|e[ds]?)|own(ers?|ed|s)?|manage[drs]?|belongs?|in charge|responsible',
  /** After "who", these are about the company as well. */
  runsIt: 'run~|operating|get|got',
  owns: 'own(ers?|ed|s)?|belongs?|get|got',

  size: 'capacit~|nameplate|how (big|large)|size|bigger|larger',
  stores: 'hold~|stor~|tank~',
  daily: '(per|a|each) day|daily|refine|process',
  amounts:
    'how (many|much)|able|maximum|handle|carry|make|generate|produce|installed|design~|total|million|day|fuel|products?|petrol|standard|feet',

  where:
    'wher~|locat~|situated|sited|address|positions?|(which|what|in) (\\w+ )?(states?|town|city|area|place|side|lga)|on land|at sea|~shore|cross~|pass~|((go|goes|runs?) )?through|routes?|map|in P',
  exact: 'coordinates?|gps|(lat|long)itude|surveyed|exact|precise',
  states: 'states?|cross~|through',
  shore: '~shore|on land',

  when: 'when|(what|which) (year|month|date|day|time)|date',
  status:
    '(status|operat|function|work|activ|run|flow|construct|abandon|produc|happen|exist)~|condition|situation|down|up|idle|loading|back on .*grid|live|state of',
  same: 'same|differ~|between',
};

/** What can happen on a day, and what of this tells a status. */
const happens = `(${matters.join('|')})~`;
const isEvent = new RegExp(`^(${matters.join('|')})`);
const changes = `(${matters.slice(0, 5).join('|')})~`;

/** What a unit is called. */
const sizeUnits = ['barrel', 'litre|m³', 'tonne', 'megawatt|mw', 'cubic|~scf'];

/** Verbs that say something only together with another word: "take FID", "reach Kaduna". */
const light =
  /^(tak\w*|left|reach\w*|get|got|come|came|go|going|serves?|after|because|since|used?|again|not|new|names?|compar\w*|cover\w*|includ\w*|belong\w*|part)$/;
/** Too common on this map to show that a sentence answers a question. */
const common =
  /^(gas|oil|crude|fuel|plants?|power|fields?|petroleum|energy|states?|nigeria|niger)$/;

export function readRequest(reader: Reader, assets: readonly Asset[], isPair: boolean) {
  const { has, take, q } = reader;
  const { size, stores, daily, amounts, status } = requests;
  const facets = new Set<Facet>();

  take(
    'is it true( that)?|true or false|(is|was) (that|this|it) (so|true|right|correct)|i (heard|read)( that)?',
  );
  const isCompared = isPair && take(requests.same);
  const isExact = take(requests.exact);
  if (take(requests.where) || isExact) facets.add('location');
  const isWho = take(requests.who);
  if (take(requests.runs) || (isWho && take(requests.runsIt))) facets.add('operator');

  const unit = sizeUnits.find((words) => has(`(${words})~`));
  if (
    has(`${size}|how (many|much) .*(can|could|able|${stores})|what (can|could) (it|A) \\w+`) ||
    (unit && has('how many'))
  ) {
    facets.add('capacity');
    take(`${size}|${stores}|${daily}|${amounts}|(${sizeUnits.join('|')})~`);
  }
  /** The words of the question that stand in a record. */
  const told: string[] = [];
  /** Those that say what happened, in "when was it commissioned". */
  const asked: string[] = [];
  if (take(requests.when)) {
    facets.add('dates');
    asked.push(...q.tokens.flatMap(({ text }) => (isEvent.test(text) ? text : [])));
    take(`${status}|${happens}|planned|expected|will`);
  } else if (!facets.has('capacity') && take(`${status}|${changes}`)) facets.add('status');

  // Every reply gives the day of its sources, which is the answer to "now" and "today".
  if (take('now|today|(current|present)~( state)?|moment') && !facets.size) facets.add('status');

  /** Those that no record answers, or the whole question. */
  const missing: string[] = [];
  const isKnown = (word: string) => assets.some((asset) => isTold(patternOf(word), asset));
  for (const { tokens, surface } of reader.left()) {
    const words = tokens.flatMap(({ text, surface: own }) =>
      isJoint(text) || light.test(text) ? [] : isKnown(text) ? text : own.toLowerCase(),
    );
    if (words.every(isKnown)) {
      reader.add(indexesOf(tokens));
      told.push(...words);
    } else missing.push(surface);
  }
  const isLoose = told.length > 0;
  for (const { type, tokens, surface } of reader.understood().uses) {
    if (type !== 'place') continue;
    const known = tokens.map((token) => q.tokens[token]?.text ?? '').filter(isKnown);
    told.push(...known.filter((word) => !common.test(word)));
    // "Bigger than Port Harcourt" is about another place than the record.
    if (!known[0] && !facets.has('location')) missing.push(surface);
  }

  if (told[0]) {
    if (has('from')) facets.delete('location');
    if (
      !facets.size ||
      (isLoose && !/capacity|dates/.test([...facets].join()) && (isWho || !facets.has('operator')))
    )
      facets.add('details');
    // "Where does it get its gas from" is not answered by the word "gas" alone.
    if (!missing[0] && has('which|what|where') && told.every((word) => common.test(word)))
      missing.push(q.original);
  } else if (isWho && !facets.size) facets.add('operator');
  // "All refineries but Dangote" is about the others.
  if (has('but A')) missing.push(q.original);

  return {
    has,
    isCompared,
    facets: missing[0] ? [] : [...facets],
    unit,
    /** What to look for in the sentences of a record. */
    told: told.map(patternOf),
    events: asked.map(patternOf),
    missing,
  };
}
