// Which figures a question names, for which months each of them, and what to do with them.
import type { Context, OperationValue, Span, TaggedQuestion, UnitValue } from '../../contract.ts';
import { isPartOf, wholeOf } from '../../engine/index.ts';
import { namesQuantity } from '../../lexicon/roots.ts';
import { hasWord, spansOf, surfaceOf, wordsOf } from '../../taggers/span.ts';
import { unique } from '../../../shared/unique.ts';
import { askedIn, countsBefore, linksBefore, phrasesIn, takenAway } from '../asked.ts';
import { asksYesNo } from '../claims.ts';
import { isAlike, latestOfAll, partOf, type Part } from '../figures.ts';
import { inWantedUnit } from '../wanted.ts';

/** A measure with its months, and the calculations for it: "average crude and total gas". */
export interface OwnPart extends Part {
  operations: OperationValue[];
}

export type Task =
  /** The figures, and nothing else. */
  | 'side'
  /** One figure against another: the difference, how many times as much, which is highest. */
  | 'against'
  /** The same calculation for each measure on its own. */
  | 'each'
  /** Added up. */
  | 'sum'
  /** The first without the second. */
  | 'minus';

export interface Request {
  task: Task;
  parts: OwnPart[];
  operations: OperationValue[];
  isYesNo: boolean;
  /** "Associated gas flared": what one name says about the other, which nobody publishes. */
  limited: string | undefined;
  /** Shares of one part in another, which a comparison of the two shows anyway. */
  shares: string[];
  /** "Imports minus supply". "Without" says that one is in the other. */
  isPlainMinus: boolean;
  /** "Did imports exceed supply every month?" */
  isEvery: boolean;
  uses: Span[];
  words: number[];
}

/** Calculations that need one measure, or that nobody offers. */
const notHere = new Set<OperationValue['name']>([
  'unsupported',
  'threshold',
  'largest-change',
  'parts',
  'share',
]);

/** Words that change nothing once several figures stand side by side, each with its month. */
const sidePhrases = [
  'which month is each for',
  'which month each is for',
  'side by side',
  'both',
  'each',
  'each of',
  'respectively',
  'as well',
  'as well as',
  'too',
  'while',
  'whereas',
];
const addingPhrases = ['plus', 'together', 'altogether', 'put together', 'added to', 'combined'];

export function read(q: TaggedQuestion, ctx: Context): Request | undefined {
  const asked = askedIn(q);
  if (!asked) return undefined;
  const { measures, periods, operations, units, negations, ruledOut } = asked;
  if (operations.some(({ value }) => notHere.has(value.name))) return undefined;

  // "What is the difference between crude oil and condensate" and "what is crude oil and what is
  // condensate" are about the words. With "production" or a month they are about the figures.
  const isAboutWords =
    !periods.length &&
    !units.length &&
    /\bwhat (is|are) (the )?(main |key )?differences? between\b|^what (is|are) .* and what (is|are) /.test(
      wordsOf(q),
    ) &&
    !q.tokens.some(({ text }) => namesQuantity(text) && text !== 'flaring');
  if (isAboutWords) return undefined;

  const minus = takenAway(asked, ctx);
  const isUnclear = minus?.some(({ value }) => value.ids.length > 1);
  if (!minus || isUnclear || minus.length > 1 || (minus.length && measures.length !== 1))
    return undefined;

  const named = [...measures, ...minus].sort((a, b) => a.start - b.start);
  // "When was flaring highest, and what were exports" asks for the highest of only one.
  const at = q.tokens.findIndex(
    ({ index, text }) => /^(what|how)$/.test(text) && q.tokens[index - 1]?.text === 'and',
  );
  const isBehind = ({ start }: Span) => start > at;
  if (at > 0 && operations[0] && !operations.some(isBehind) && !named.every(isBehind))
    if (named.some(isBehind)) return undefined;
  const isInTurn =
    named.length === periods.length && named.length > 1 && hasWord(q.tokens, /^respectively$/);
  const times = isInTurn
    ? new Map(named.map((span, at) => [span, [periods[at] as Span<'period'>]] as const))
    : pairUp(named, periods, q.tokens);
  const parts = times && inShared(partsOf(named, times, ctx));
  // "Gas minus gas" has one figure, and nothing to take away from it.
  const isOne = parts?.length === 1 && (minus.length > 0 || !ruledOut.length);
  if (!parts?.length || isOne) return undefined;
  const wanted = inUnits(parts, named, units, countsBefore(q, units).length > 0);
  if (!wanted) return undefined;

  const beside = phrasesIn(q, sidePhrases);
  // The "combined" of "combined oil" is a part of the name.
  const adding = phrasesIn(q, addingPhrases).filter(
    (at) => !named.some((span) => span.tokens.includes(at)),
  );
  // "Did petrol imports exceed domestic petrol?" and "petrol imports against diesel imports"
  const above = linksBefore(q, named, ['exceed', 'exceeds', 'exceeded']);
  const facing = linksBefore(q, named, ['against']);
  const task = minus.length
    ? 'minus'
    : above.length || (facing.length && !operations.length)
      ? 'against'
      : taskOf(q, wanted, operations, adding, ctx);
  // Several figures, of which one is ruled out: "how much higher was crude than not gas"
  if (!task || (/^(against|sum|minus)$/.test(task) && parts.length < 2)) return undefined;
  // "Crude in June minus condensate in May" is no part of anything.
  const whenEach = new Set(parts.map((part) => part.periods.map(({ start }) => start).join()));
  if (task === 'minus' && whenEach.size > 1) return undefined;
  if (task === 'each') divide(wanted, named, operations);
  // "Gas against domestic sales, plus domestic sales as a share of gas": the reply to the first two
  // has their share.
  const shares = wanted.flatMap(({ id, view: { measure } }) =>
    task === 'against' &&
    measure.formula?.kind === 'share' &&
    [measure.formula.part, measure.formula.whole].every((own) => parts.some((it) => it.id === own))
      ? [id]
      : [],
  );
  // "Plus the share for 2025" is asked for a time of its own.
  const isOwnTime = ({ id, periods: own }: Part) =>
    shares.includes(id) && own.some((span) => !parts[0]?.periods.includes(span));
  if (parts.some(isOwnTime)) return undefined;
  return {
    task,
    limited: task === 'side' ? limitedIn(q, wanted, named, ctx) : undefined,
    parts: wanted.filter(({ id }) => !shares.includes(id)),
    shares,
    operations: [
      ...operations.map((span) => span.value),
      ...above.map(() => ({ name: 'compare', direction: 'up' }) as const),
    ],
    isYesNo: asksYesNo(q),
    isEvery: operations.some(({ surface }) => /^(every|each) month$/i.test(surface)),
    isPlainMinus: negations.some(({ surface }) => /^(minus|less)\b/i.test(surface)),
    uses: [
      ...named,
      ...periods,
      ...operations,
      ...units,
      ...negations,
      ...ruledOut,
      ...countsBefore(q, [...named, ...units]),
      // "Which month is each for"
      ...spansOf(q, 'question').filter(
        ({ start, value }) =>
          beside.includes(start) || (value.word === 'when' && extremesOnly(operations)),
      ),
    ],
    words: [
      ...beside,
      ...(task === 'sum' ? adding : []),
      ...(task === 'against'
        ? [
            ...phrasesIn(q, ['which one']),
            ...above,
            ...facing,
            ...linksBefore(q, named, ['to']),
            ...(shares.length ? adding : []),
          ]
        : []),
      ...linksBefore(q, units, ['to', 'into', 'as']),
    ],
  };
}

/**
 * The time of each measure. One time is meant for all measures, and one measure can have several
 * times. "Crude in May and gas in July" has one time for each. Anything else is not understood.
 */
function pairUp(
  measures: readonly Span<'measure'>[],
  periods: readonly Span<'period'>[],
  tokens: TaggedQuestion['tokens'],
): Map<Span<'measure'>, readonly Span<'period'>[]> | undefined {
  // "Crude, gas, May, July" is two runs, and "crude in May and gas in July" is four.
  const runs: (Span<'measure'> | Span<'period'>)[][] = [];
  for (const span of [...measures, ...periods].sort((a, b) => a.start - b.start)) {
    const run = runs.at(-1);
    if (run?.[0]?.type === span.type) run.push(span);
    else runs.push([span]);
  }
  /** "Latest gas": the time belongs to the name behind it, unless a comma parts them. */
  const isBefore = (time: Span | undefined, name: Span | undefined) =>
    !!time && time.end === name?.start && !tokens[name.start]?.gap.includes(',');
  const isJoined = (span: Span | undefined) =>
    /^(and|or|with|to|against|versus|than)$/.test(tokens[(span?.start ?? 0) - 1]?.text ?? '');
  // "Crude in June and latest gas", "latest crude and gas in June"
  const [[one] = [], [two, three, four] = [], [five] = []] = runs;
  if (runs.length === 3 && runs.flat().length === 4 && two && three && !four && one && five)
    if (isBefore(three, five) || (isBefore(one, two) && !isJoined(five)))
      return new Map(
        one.type === 'measure'
          ? [
              [one, [two as Span<'period'>]],
              [five as Span<'measure'>, [three as Span<'period'>]],
            ]
          : [
              [two as Span<'measure'>, [one]],
              [three as Span<'measure'>, [five as Span<'period'>]],
            ],
      );
  const isEach = runs.length > 3;
  if (isEach && runs.length % 2) return undefined;
  const step = runs[0]?.[0]?.type === 'measure' ? 1 : -1;
  // "Oil and latest gas, June 2026" does not say what June is for.
  const isUnclear = runs.some(
    (run, at) =>
      run[0]?.type === 'period' && isJoined(run[0]) && isBefore(run.at(-1), runs[at + 1]?.[0]),
  );
  if (isEach && step === 1 && isUnclear) return undefined;
  return new Map(
    runs.flatMap((run, at) =>
      run.flatMap((span) =>
        span.type === 'measure'
          ? [[span, isEach ? (runs[at + step] as Span<'period'>[]) : periods] as const]
          : [],
      ),
    ),
  );
}

/** "The latest month for which both are available": the same month for all of them, if there is one. */
function inShared(parts: OwnPart[]): OwnPart[] {
  const isShared = parts.some(({ periods }) =>
    periods.some(({ value }) => value.form === 'latest' && value.shared),
  );
  const month = isShared && latestOfAll(parts.map(({ view }) => view));
  return month ? parts.map((part) => ({ ...part, months: [month] })) : parts;
}

/** Every measure once. An unclear name stands for all that it could mean. */
function partsOf(
  named: readonly Span<'measure'>[],
  times: ReadonlyMap<Span<'measure'>, readonly Span<'period'>[]>,
  { measures }: Context,
): OwnPart[] {
  const parts = new Map<string, OwnPart>();
  for (const span of named)
    for (const id of span.value.ids) {
      const view = measures.get(id);
      if (!view) continue;
      const own = parts.get(id);
      const periods = unique([...(own?.periods ?? []), ...(times.get(span) ?? [])]);
      parts.set(id, { ...partOf(view, periods), operations: [] });
    }
  return [...parts.values()];
}

/**
 * One unit is meant for every measure it fits. With several, each is for the measures before it.
 * "How many barrels" asks for the volume of the month, and "in barrels" may be the daily rate.
 */
function inUnits(
  parts: readonly OwnPart[],
  named: readonly Span<'measure'>[],
  units: readonly Span<'unit'>[],
  isAmount: boolean,
): OwnPart[] | undefined {
  const unitOf = (id: string): UnitValue | undefined => {
    if (units.length < 2) return units[0]?.value;
    const last = named.findLast((span) => span.value.ids.includes(id));
    return units.find((unit) => last && unit.start > last.start)?.value;
  };
  const wanted = parts.map((part): OwnPart | undefined => {
    const unit = unitOf(part.id);
    if (!unit) return part;
    const { view, volume, refusal } = inWantedUnit(part.view, unit, part.months) ?? {};
    if (view) return { ...part, view: (isAmount && volume) || view };
    return refusal === undefined ? undefined : { ...part, refusal };
  });
  return wanted.every((part) => part !== undefined) ? wanted : undefined;
}

/** The highest or lowest is asked for, and nothing else is to be worked out. */
const extremesOnly = (operations: readonly Span<'operation'>[]) =>
  operations.length > 0 && operations.every(({ value }) => /^(max|min|list)$/.test(value.name));

/** Two names for one figure: "domestic gas flared", "how much of the associated gas was exported". */
function limitedIn(
  q: TaggedQuestion,
  parts: readonly Part[],
  [first, second = first, ...others]: readonly Span<'measure'>[],
  ctx: Context,
): string | undefined {
  const { tokens, original } = q;
  const [{ id: a } = { id: '' }, { id: b } = { id: '' }] = parts;
  const between = tokens.slice(first?.end, second?.start).map(({ text }) => text);
  const isOne =
    first === second ||
    (/\b(how much|percentage|share|part) of\b/.test(original) && !between.includes('and')) ||
    (between.length > 0 && between.every((it) => /^(that|which|is|was|were|got)$/.test(it)));
  return isOne &&
    parts.length === 2 &&
    !others.length &&
    !isPartOf(a, b, ctx) &&
    !isPartOf(b, a, ctx)
    ? surfaceOf(q, tokens.slice(first?.start, second?.end))
    : undefined;
}

/** "Rise" and "change" are about time. "The difference between" is about whatever is named twice. */
const isMovement = ({ surface, value }: Span<'operation'>) =>
  value.name === 'difference' &&
  (value.against !== undefined ||
    /\b(chang|ris|rose|fall|fell|gr[eo]w|increas|decreas|dro|declin|up\b|down\b)/i.test(surface));

function taskOf(
  { tokens }: TaggedQuestion,
  parts: readonly Part[],
  operations: readonly Span<'operation'>[],
  adding: readonly number[],
  ctx: Context,
): Task | undefined {
  const names = operations.map((span) => span.value.name).filter((name) => name !== 'list');
  const has = (...wanted: typeof names) => wanted.some((name) => names.includes(name));
  const sums = operations.filter((span) => span.value.name === 'sum');
  const ids = parts.map((part) => part.id);
  if (adding.length && !names.some((name) => name !== 'sum')) return 'sum';
  if (sums.some((span) => /^(sum|add)/i.test(span.surface))) return 'sum';
  if (sums.length === 1 && names.length === 1) {
    // "Total petrol imports and domestic petrol" is a total of both, if there is one.
    const isOneMonth = parts.every((part) => part.months.length === 1);
    return wholeOf(ids, ctx) || (isOneMonth && isAlike(parts)) ? 'sum' : 'each';
  }
  const isAcross =
    operations.every((span) => !/month/i.test(span.surface)) &&
    (parts.every((part) => part.months.length === 1) || tokens.some(({ text }) => text === 'or'));
  if (has('max', 'min', 'rank') && isAcross) return 'against';
  if (operations.some(isMovement)) return 'each';
  if (has('compare', 'difference', 'ratio')) {
    // "Was June better than May for oil and gas?"
    const isTwoTimes = parts.every(
      ({ periods }) => periods.length > 1 && periods.every(({ value }) => value.form === 'month'),
    );
    return isTwoTimes ? 'each' : 'against';
  }
  return names.length ? 'each' : 'side';
}

/** Gives each measure the calculations before it, or all of them when one is meant for all. */
function divide(
  parts: readonly OwnPart[],
  named: readonly Span<'measure'>[],
  operations: readonly Span<'operation'>[],
): void {
  const own = operations.filter((span) => span.value.name !== 'list');
  const startOf = (part: Part) =>
    named.find((span) => span.value.ids.includes(part.id))?.start ?? Number.MAX_SAFE_INTEGER;
  const [firstPart = 0] = parts.map(startOf).sort((a, b) => a - b);
  // "Highest oil month and lowest gas month": one before each measure.
  const isDivided = own.length > 1 && own.some((span) => span.start > firstPart);
  for (const part of parts) {
    const before = own.findLast((span) => span.start < startOf(part));
    const spans = isDivided && before ? [before] : own;
    part.operations = [...new Map(spans.map(({ value }) => [value.name, value])).values()];
  }
}
