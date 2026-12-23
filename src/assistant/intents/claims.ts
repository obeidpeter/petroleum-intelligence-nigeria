// Words that an answer about a figure takes into account although no tagger or no calculation needs
// them. For Score.uses and Score.words.
import type { OperationValue, SeriesView, Span, TaggedQuestion } from '../contract.ts';
import { viewIn } from '../engine/index.ts';
import { isActivity } from '../lexicon/roots.ts';
import { politeWords } from '../lexicon/words.ts';
import { spansOf } from '../taggers/span.ts';
import { perDay } from '../../shared/conversion.ts';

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
          uses.some(
            (used) =>
              used.type === 'measure' &&
              (used.start === span.end || question.tokens[span.end]?.text === 'drilling'),
          ),
      )
    : [];

/** Words that say what the figure is anyway: "per day" for a daily rate, "drilling" for rigs. */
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
      const isFigure = /^(what|latest|exact)$/.test(word(index - 1)) && word(index + 1) !== 'of';
      return !isAmount || isFigure ? [index] : [];
    }
    // Every rig that the source counts is one.
    if (quantity === 'count' && text === 'drilling') return [index];
    if (quantity !== 'rate') return [];
    if (text === 'daily') return [index];
    if (text === 'rate') return isRate || word(index - 1) === 'daily' ? [index] : [];
    return text === 'day' && /^(per|a|each|every)$/.test(word(index - 1)) ? [index - 1, index] : [];
  });
}

const auxiliary = /^(is|are|was|were|did|does|do|has|have|had)$/;

/** "Is" in "is it rising", when the question names nothing that is or does something. */
export const openingVerb = ({ tokens }: TaggedQuestion): number[] =>
  auxiliary.test(tokens[0]?.text ?? '') ? [0] : [];

/** "Did it rise", also after "please", a comma or another sentence. */
export function isYesNo({ tokens }: TaggedQuestion): boolean {
  let isStart = true;
  return tokens.some(({ text, gap }) => {
    isStart ||= /[,.;:?!]/.test(gap);
    const isFound = isStart && auxiliary.test(text);
    isStart &&= politeWords.has(text);
    return isFound;
  });
}

/**
 * The unit in which a figure is asked for: undefined for its own unit, and null when the words fit
 * no figure of this measure, such as "per day" next to a price, or name two units.
 *
 * "By how many barrels did it rise" is about a rate: in barrels alone, the longer month would have
 * more of them. Only a total is counted that way.
 */
export function unitAskedFor(
  view: SeriesView,
  units: readonly Span<'unit'>[],
  isTotal = false,
): string | undefined | null {
  const { quantity, unit: own } = view.measure;
  if (new Set(units.map(({ value }) => value.unit ?? value.per)).size > 1) return null;
  const { unit, per } = units[0]?.value ?? {};
  const daily = unit && !isTotal && quantity === 'rate' && perDay(unit);
  if (daily && viewIn(view, daily)) return daily;
  if (unit || !per) return unit;
  if (quantity === 'volume' && per === 'day') return `${own}/d`;
  const isOwn = quantity === (per === 'day' ? 'rate' : per === 'month' ? 'volume' : '');
  return isOwn || own.endsWith(`/${per}`) ? undefined : null;
}

/** The word before a place, apart from small ones and from other spans: "above the 2025 average". */
export function wordBefore(
  { tokens }: TaggedQuestion,
  start: number,
  spans: readonly Pick<Span, 'tokens'>[] = [],
): string {
  const isSmall = ({ index, text }: TaggedQuestion['tokens'][number]) =>
    /^(in|the|for|of|on|it|was|that|its|an?)$/.test(text) ||
    spans.some((span) => span.tokens.includes(index));
  return tokens.slice(0, start).findLast((token) => !isSmall(token))?.text ?? '';
}

/**
 * The direction that words like "worse" mean for a measure. More flaring is worse, and more of
 * anything else is better. Which price is better depends on who asks. Other words keep the
 * direction that they were read with.
 */
export function directionMeant(
  words: string,
  direction: OperationValue['direction'],
  measure: SeriesView['measure'] | undefined,
): OperationValue['direction'] {
  if (!measure || !/better|worse|improv/i.test(words)) return direction;
  if (measure.quantity === 'price') return undefined;
  return /worse/i.test(words) === measure.id.startsWith('gas-flared') ? 'up' : 'down';
}
