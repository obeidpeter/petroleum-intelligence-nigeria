// Words that an answer about a figure takes into account although no tagger or no calculation needs
// them. For Score.uses and Score.words.
import type { Context, SeriesView, Span, TaggedQuestion } from '../contract.ts';
import { isActivity } from '../lexicon/roots.ts';
import { figureWords } from '../lexicon/words.ts';
import { spansOf } from '../taggers/span.ts';

/** The measure, when the words name exactly one and it has figures. */
export function settledView(
  span: Span<'measure'> | undefined,
  { measures }: Context,
): SeriesView | undefined {
  const [id, ...others] = span?.value.ids ?? [];
  return id && !others.length && !span?.value.partial ? measures.get(id) : undefined;
}

/** Which spans of a question are ruled out: June in "2025 except June". */
export function ruledOut(question: TaggedQuestion): {
  isAsked: (span: Span) => boolean;
  /** The words that rule out one of these spans. An intent has to use them. */
  negating: (spans: readonly Span[]) => Span[];
} {
  const polarity = spansOf(question, 'polarity');
  const excluded = new Set(polarity.flatMap(({ value }) => value.negates));
  return {
    isAsked: ({ tokens }) => !tokens.some((token) => excluded.has(token)),
    negating: (spans) =>
      polarity.filter(({ value }) =>
        spans.some(({ tokens }) => tokens.some((token) => value.negates.includes(token))),
      ),
  };
}

/**
 * Whether several times can be asked for together. "In June and in 2025" can. "Oil in 2025 in June
 * 2026" says two things that do not fit together, unless they are times of one kind.
 */
export const areListed = (
  { tokens }: TaggedQuestion,
  periods: readonly Span<'period'>[],
): boolean =>
  periods.every((period, index) => {
    const before = periods[index - 1];
    if (!before || before.value.form === period.value.form) return true;
    const between = tokens.slice(before.end, period.start).map(({ text }) => text);
    return (
      between.every((text) => /^(and|or|in|for|of|the)$/.test(text)) &&
      (tokens[period.start]?.gap === ',' || between.some((text) => /^(and|or)$/.test(text)))
    );
  });

/** "How many" right before something that is counted: "how many active rigs". */
export const countWords = (
  question: TaggedQuestion,
  uses: readonly Span[],
  { measure }: SeriesView,
): Span[] =>
  ['count', 'days'].includes(measure.quantity)
    ? spansOf(question, 'question').filter(
        (span) =>
          span.value.word === 'how-many' &&
          uses.some((used) => used.type === 'measure' && used.start === span.end),
      )
    : [];

/** Words that say what the figure is anyway: "per day" and "rate" for a daily rate. */
export function unitWords(
  { tokens }: TaggedQuestion,
  measure: Span<'measure'>,
  { measure: { quantity } }: SeriesView,
): number[] {
  const word = (index: number) => tokens[index]?.text ?? '';
  // "The crude oil rate" may be a price. "The rate of crude oil production" is not.
  const isRate = measure.tokens.some((index) => isActivity(word(index)));
  return tokens.flatMap(({ index, text }) => {
    if (text === 'value') {
      // "The value of gas exports" would be money. "What value" and "the latest value" are not.
      const isAmount = quantity === 'rate' || quantity === 'volume';
      const isFigure =
        /^(what|latest|exact|highest|lowest|maximum|minimum|average)$/.test(word(index - 1)) &&
        word(index + 1) !== 'of';
      return !isAmount || isFigure ? [index] : [];
    }
    if (quantity !== 'rate') return [];
    if (text === 'daily') return [index];
    if (text === 'rate') return isRate || word(index - 1) === 'daily' ? [index] : [];
    return text === 'day' && /^(per|a|each|every)$/.test(word(index - 1)) ? [index - 1, index] : [];
  });
}

const isMonthWord = (text: string) => /^months?$/.test(text);

/**
 * Words that ask nothing more of a reply with a figure for each month: "every month", "respectively",
 * "how big", "the official figures", "in one month". `uses` are the spans that the intent understands.
 */
export function monthWords({ tokens }: TaggedQuestion, uses: readonly Span[]): number[] {
  const used = new Set(uses.flatMap((span) => span.tokens));
  return tokens
    .filter(({ index, text }) => {
      const [before, next] = [tokens[index - 1], tokens[index + 1]];
      if (used.has(index)) return false;
      if (isMonthWord(text)) return (before?.number ?? 1) === 1;
      if (/^(one|single)$/.test(text)) return isMonthWord(next?.text ?? '');
      if (/^(big|large|wide|great|high|low)$/.test(text)) return before?.text === 'how';
      if (/^(official|officially|reported|published)$/.test(text))
        return (
          !!next && (used.has(next.index) || figureWords.has(next.text) || isMonthWord(next.text))
        );
      return /^(each|every|separately|respectively|individually)$/.test(text);
    })
    .map(({ index }) => index);
}
