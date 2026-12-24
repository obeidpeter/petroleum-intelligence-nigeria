// What a question asks for, and what it rules out. For intents that read more than one figure.
import type { Context, Span, SpanType, TaggedQuestion } from '../contract.ts';
import { isPartOf } from '../engine/index.ts';
import { range, spansOf } from '../taggers/span.ts';

export interface Asked {
  measures: Span<'measure'>[];
  periods: Span<'period'>[];
  operations: Span<'operation'>[];
  units: Span<'unit'>[];
  /** Named only to say that it is not meant: "crude" in "condensate, not crude". */
  ruledOut: Span[];
  /** The negations that do so. */
  negations: Span<'polarity'>[];
}

/**
 * The spans that a figure depends on. Undefined when they do not say which figure is meant: a name
 * that is only a part of one, two names that run into each other, a time that cannot be read, a
 * calculation by quarter, or a negation of something else.
 */
export function askedIn(question: TaggedQuestion): Asked | undefined {
  const negations = spansOf(question, 'polarity').filter((span) => span.value.negates.length);
  const excluded = new Set(negations.flatMap((span) => span.value.negates));
  const isOut = (span: Pick<Span, 'tokens'>) => span.tokens.some((token) => excluded.has(token));
  const kept = <Type extends SpanType>(type: Type) =>
    spansOf(question, type).filter((span) => !isOut(span));
  const ruledOut = (['measure', 'period', 'unit'] as const).flatMap((type): Span[] =>
    spansOf(question, type).filter(isOut),
  );
  const isAboutThem = negations.every(({ value: { negates } }) =>
    ruledOut.some((span) => span.tokens.some((token) => negates.includes(token))),
  );
  const [measures, periods, operations] = [kept('measure'), kept('period'), kept('operation')];
  return isAboutThem &&
    !measures.some(({ value }) => value.partial) &&
    !runTogether(question, measures, periods) &&
    !periods.some(({ value }) => value.form === 'unread') &&
    operations.every(({ value }) => (value.by ?? 'month') === 'month')
    ? { measures, periods, operations, units: kept('unit'), ruledOut, negations }
    : undefined;
}

/**
 * The measures that are to be taken away from another: "gas production without the gas flared" and
 * "gas that is not flared". "Condensate, not crude" takes nothing away. Undefined when it could mean
 * either, as in "gas production, not exports", or when something else is ruled out.
 */
export function takenAway(
  { measures, ruledOut, negations }: Asked,
  context: Context,
): Span<'measure'>[] | undefined {
  const out = ruledOut.filter((span) => span.type === 'measure');
  if (out.length < ruledOut.length) return undefined;
  if (negations.some(({ surface }) => /^(minus|without|excluding|less)\b/i.test(surface)))
    return out;
  const isInside = out.some(({ value: { ids } }) =>
    measures.some((span) => isPartOf(ids[0] ?? '', span.value.ids[0] ?? '', context)),
  );
  if (!isInside) return [];
  return out.every(({ surface }) => /ed$/i.test(surface)) ? out : undefined;
}

/**
 * "Crude oil production price" is no list of two figures, and "condensate share of crude oil" is
 * none either. Another word or a comma stands between those.
 */
const runTogether = (
  { tokens }: TaggedQuestion,
  measures: readonly Span<'measure'>[],
  periods: readonly Span<'period'>[],
): boolean =>
  periods.length < measures.length &&
  measures.some(({ end }, at) => {
    const next = measures[at + 1]?.start;
    const between = next === undefined ? undefined : tokens.slice(end, next + 1);
    return between?.every(
      ({ index, gap, text }) =>
        !/[,;:.?!]/.test(gap) &&
        (index === next ||
          text === 'of' ||
          periods.some(
            (period) =>
              period.tokens.includes(index) ||
              (/^(in|for|during)$/.test(text) && period.start === index + 1),
          )),
    );
  });

/** "How many" right before one of these: "how many rigs", "how many barrels". */
export const countsBefore = (
  question: TaggedQuestion,
  spans: readonly Span[],
): Span<'question'>[] =>
  spansOf(question, 'question').filter(
    ({ value, end }) => value.word === 'how-many' && spans.some((span) => span.start === end),
  );

/** The indexes of the words of these phrases, wherever they occur: "which month is each for". */
export function phrasesIn({ tokens }: TaggedQuestion, phrases: readonly string[]): number[] {
  const found = new Set<number>();
  for (const phrase of phrases) {
    const words = phrase.split(' ');
    for (const { index } of tokens)
      if (words.every((word, at) => tokens[index + at]?.text === word))
        for (const at of range(index, index + words.length)) found.add(at);
  }
  return [...found];
}

/** The word right before one of these spans when it only links it: "to litres", "of crude to condensate". */
export const linksBefore = (
  { tokens }: TaggedQuestion,
  spans: readonly Span[],
  words: readonly string[],
): number[] =>
  spans.map((span) => span.start - 1).filter((at) => words.includes(tokens[at]?.text ?? ''));

/** "Is crude higher than condensate?" wants a yes or a no. */
export const isYesOrNo = ({ tokens }: TaggedQuestion): boolean =>
  /^(is|are|was|were|did|does|do|has|have|had)$/.test(
    tokens.find(({ text }) => !/^(and|so|please|abeg|hello|hi|or)$/.test(text))?.text ?? '',
  );
