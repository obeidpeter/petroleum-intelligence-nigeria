// Many words ask for a calculation only in some places: "the top month" and "on top of", "oil
// production fell" and "fall under a regulator", "the average or mean" and "I mean". Each test here
// answers for one group of words whether this is such a place.
import { isActivity } from '../../lexicon/roots.ts';
import { fall, politeWords, rise } from '../../lexicon/words.ts';
import { isPartOfWhole } from '../requests.ts';
import type { Sentence } from '../sentence.ts';

/** `at` is the first word of the phrase, and `end` the index after its last. */
type Test = (s: Sentence, at: number, end: number) => boolean;

/** "Top three months", "maximum crude production", "the minimum in 2026". */
const figure: Test = (s, at, end) => {
  const next = s.number(end) === undefined ? end : end + 1;
  if (s.is(next, 'month|months|quarter|quarters|year|years|day|days')) return true;
  const isOf = s.is(next, 'of|for|in');
  if (isOf && s.is(at - 1, 'at|on')) return false;
  if (!isOf && s.startsFigure(next)) return true;
  if (!s.isAboutFigures()) return false;
  if (s.is(next, 'and|or') && s.is(next + 1 + Number(s.is(next + 1, 'the')), extremes)) return true;
  return s.is(at, 'best|worst|top|bottom')
    ? s.has('month|months') && s.isClosed(next)
    : s.isClosed(next);
};
const extremes =
  'highest|lowest|maximum|minimum|high|low|best|worst|top|bottom|peak|cheapest|costliest|expensive';

/** Something becomes more or less, and nobody changes a thing himself. */
const becomes: Test = (s, at, end) => {
  if (s.is(at - 1, 'i|you|can|should|must|climate') || s.is(end, 'my|your|off')) return false;
  // "Production to fall", but not "how to reduce".
  if (s.is(at - 1, 'to') && !s.isMeasured(at - 2)) return false;
  // "Fall under" a regulator.
  if (s.is(at, 'fall|falls') && s.is(end, 'under|within|into|due|outside|through')) return false;
  let next = end;
  while (s.is(next, 'of|in|to|the|a|an|for')) next++;
  return (
    !s.isOther(next) &&
    !s.is(
      next,
      'ownership|owner|name|address|location|law|policy|rule|rules|mind|phone|password|account|document|documents',
    )
  );
};

const tests = {
  figure,
  change: becomes,

  /** "The most oil", "most rigs in 2025", "produced most in June", but not "most of" and "most recent". */
  most: (s, at, end) => {
    const isEnd = s.isClosed(end) && !s.is(end, 'of|recent|recently');
    // "In which month were most rigs active", and not "were most rigs active"
    const isAsked =
      at === s.start ||
      s.is(at - 1, 'the') ||
      isActivity(s.word(at - 1)) ||
      (s.has('month|year|quarter') && s.is(at - 1, 'had|has|were|was|are'));
    return (
      (isAsked && (isEnd || (!s.is(end, 'of') && s.startsFigure(end)))) ||
      (isEnd && s.has(`change|changed|${rise}|${fall}`))
    );
  },

  /** "Which month dem produce oil pass". */
  pass: (s, _, end) => s.isClosed(end) && s.has('which|what') && s.isAboutFigures(),

  /** "Record output" and "the record for oil", but not "did Nigeria record" and "on record". */
  record: (s, at, end) =>
    s.find('do|does|did|to|on', at - 3, at) === undefined &&
    (s.is(end, 'of|for') ? s.is(at - 1, 'the') : true) &&
    s.startsFigure(end),

  /** "The high and the low", "how low did it go", and "production is low". */
  level: (s, at, end) =>
    s.isAboutFigures() &&
    (s.is(at - 1, 'how')
      ? s.has('go|get|got|reach|is|was')
      : s.isClosed(end) &&
        (s.isMeasured(at - 1) || s.is(at - 1, `the|its|a|new|and|or|too|so|very|${be}`))),

  /** "Production is up", but not "set up" and "what is up with". */
  position: (s, at, end) =>
    s.isAboutFigures() &&
    !s.is(at - 2, 'what|who') &&
    (s.isMeasured(at - 1) || s.isTime(at - 1) || s.is(at - 1, `it|much|percent|${be}`)) &&
    (s.isClosed(end) || s.number(end) !== undefined || s.is(end - 1, 'on')),

  /** "The delta between June and July", but not the Delta where the oil is. */
  delta: (s, at, end) =>
    s.is(at - 1, 'the|a|what') && !s.is(at - 2, 'in') && s.is(end, 'between|in|of|from'),

  /** "July minus June", "subtract June from July". Without a second month, one is left out. */
  subtracted: (s, at, end) =>
    s.isTime(end + Number(s.is(end, 'in|the'))) &&
    s.indexes().some((index) => s.isTime(index) && (index < at || s.is(index - 1, 'from'))),

  /** An average, and not "I mean" or "what does it mean". */
  mean: (s, at, end) =>
    !s.is(at - 1, 'i|you|we|they|it|that|this|would|not|also') &&
    !s.is(end, 'when|if|by|that|it') &&
    !s.has('do|does|did') &&
    (s.is(at - 1, 'the|a|and|or|monthly|daily') ||
      s.startsFigure(end) ||
      (s.isMeasured(at - 1) && s.isClosed(end))),

  /** A sum, and not the company or the whole that a share is of: "a share of total liquids". */
  total: (s, at, end) => {
    const token = s.question.tokens[at];
    const isName = token?.capitalised && s.is(at - 1, 'did|does|by|from|with|at|to|has');
    const isWhole =
      s.is(at - 1, 'of') && s.is(at - 2, 'share|percentage|percent|proportion|fraction');
    return !token?.possessive && !s.is(end, 'e|energies|energy') && !isName && !isWhole;
  },

  /** A part of a whole, and not a request or a stock: "how much is one share". */
  share: (s, at, end) =>
    isPartOfWhole(s.question.tokens, at) &&
    !s.is(end, 'in|price|capital|holder|holders|certificate') &&
    (s.is(end, 'of') || !s.is(at - 1, 'one|per|a|each|buy|sell|own')),

  /** "How much did it move", but not "what range did it move in" or "how it moved". */
  moved: (s) => s.has('much|far|points'),

  /** "What part of petrol supply", and not "what part of the country". */
  part: (s, _, end) => s.startsFigure(end),

  /** "What percentage", but not "a 0.5% levy". */
  percentage: (s, at) => s.number(at - 1) === undefined,

  /** "June against May", "H1 against H2", but not "protect a plant against fire". */
  against: (s, _, end) =>
    s.isTime(end) ||
    (s.isAboutFigures() &&
      (s.is(end, 'the|last|that') ||
        (s.is(end - 1, 'against') && (s.isMeasured(end) || s.isSpan(end))))),

  /** "Is production stable", but not "a flat fee". */
  state: (s, _, end) => s.isAboutFigures() && s.isClosed(end),

  /** Not the plot of land that a filling station needs, nor the direction of a flare stack. */
  plot: (s, _, end) => s.startsFigure(end),

  /** "Higher than", "how much more", "which is lower", but not "tell me more". */
  comparative: (s, at, end) => {
    // "How far below the 2025 average". Right before "average", it is a limit.
    if (s.is(at, 'above|over|below|under'))
      return s.is(at - 1, 'far|much') && s.find('average', end) !== undefined;
    if (s.is(end, 'or') || s.is(at - 1, 'or|tell|know|any|one|no')) return false;
    if (s.is(end, 'than')) return s.number(end + 1) === undefined;
    return (
      s.is(at - 1, 'much|far') ||
      s.find('than', end) !== undefined ||
      s.find('which', s.start, at) !== undefined ||
      (s.has('or') && s.isClosed(end))
    );
  },

  /** "The range of production", but not "a wide range of cylinders". */
  interval: (s, at, end) =>
    s.is(end, 'of')
      ? s.startsFigure(end + 1) && !s.is(at - 1, 'price')
      : s.isAboutFigures() && (s.isClosed(end) || s.is(at - 1, 'what|which')),

  /** "Monthly production", "how much do we produce a month", but not "once a year". */
  each: (s, at, end) => {
    if (s.is(at, 'a') && s.is(at - 1, 'once|twice|times|half|in|for')) return false;
    if (s.is(end, 'ago|earlier|later|back') || (s.is(at, 'a') && s.is(end, 'of'))) return false;
    if (s.is(end, 'figure|figures|numbers|data|values')) return !s.has('licence|fee|fees');
    return (
      s.is(
        end + Number(s.is(end, 'percent|percentage')),
        `change|changes|average|trend|total|totals|${rise}|${fall}`,
      ) ||
      // "Monthly 2024 oil"
      (end === at + 1 && s.startsFigure(end + Number(s.number(end) !== undefined))) ||
      (s.isAboutFigures() && s.isClosed(end))
    );
  },

  /** "Which quarter had the highest", "the best year": each has to be worked out first. */
  sought: (s, at, end) =>
    s.has(extremes) &&
    (end > at + 1 || s.is(at - 1, extremes) || (s.isMeasured(at - 1) && s.isClosed(end))),

  request: (s, at, end) =>
    !s.is(at - 1, 'price|waiting|check|mailing|contact') && !s.is(end, 'price|as'),

  rank: (s, at) =>
    s.has('month|months|highest|lowest|largest|smallest')
      ? !s.is(at - 1, 'in|i|to|we')
      : !s.is(at, 'order|ordered') && s.isAboutFigures(),

  /** "Add June and July", but not "can I add gas to my station". */
  add: (s, at) =>
    (at === s.start || politeWords.has(s.word(at - 1)) || s.is(at - 1, 'and|you|then')) &&
    s.isAboutFigures(),

  /** "Oil production index", but not "the mode of payment". */
  index: (s, at, end) =>
    s.is(end, 'of') ? s.startsFigure(end) : s.isMeasured(at - 1) && s.isClosed(end),

  measured: (s) => s.isAboutFigures(),
  parts: (s) => s.indexes().some((at) => s.isMeasured(at)),
} satisfies Record<string, Test>;

const be = 'is|are|was|were|be|been|stay|stayed|remain|remained|got';

export type Sense = keyof typeof tests;
export default tests as Record<Sense, Test>;
