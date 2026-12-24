// Words that an answer about a figure takes into account although no tagger or no calculation needs
// them. For Score.uses and Score.words.
import { perDay } from '../../shared/conversion.ts';
import { formatPeriods } from '../../shared/periods.ts';
import type { Context, Point, SeriesView, Span, TaggedQuestion } from '../contract.ts';
import { viewIn } from '../engine/index.ts';
import { isActivity } from '../lexicon/roots.ts';
import { figureWords, politeWords, statusWords } from '../lexicon/words.ts';
import { spansOf, tokensOf } from '../taggers/span.ts';

/** The measure, when the words name exactly one and it has figures. */
export function settledView(
  span: Span<'measure'> | undefined,
  { measures }: Context,
): SeriesView | undefined {
  const [id, ...others] = span?.value.ids ?? [];
  return id && !others.length && !span?.value.partial ? measures.get(id) : undefined;
}

/** Which spans of a question are ruled out: June in "2025 except June". */
export function refuted(q: TaggedQuestion): {
  isAsked: (span: Span) => boolean;
  /** The words that rule out one of these spans. An intent has to use them. */
  negating: (spans: readonly Span[]) => Span[];
} {
  const polarity = spansOf(q, 'polarity');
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
  q: TaggedQuestion,
  uses: readonly Span[],
  { measure }: SeriesView,
): Span[] =>
  ['count', 'days'].includes(measure.quantity)
    ? spansOf(q, 'question').filter(
        (span) =>
          span.value.word === 'how-many' &&
          uses.some(
            (used) =>
              used.type === 'measure' &&
              (used.start === span.end || q.tokens[span.end]?.text === 'drilling'),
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
      const isFigure =
        /^(what|latest|exact|highest|lowest|maximum|minimum|average)$/.test(word(index - 1)) &&
        word(index + 1) !== 'of';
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

const isMonthWord = (text: string) => /^months?$/.test(text);

/**
 * Words that ask nothing more of a reply with a figure for each month: "every month", "respectively",
 * "how big", "the official figures", "in one month". `uses` are the spans that the intent understands.
 */
export function monthWords({ tokens }: TaggedQuestion, uses: readonly Span[]): number[] {
  const used = new Set(tokensOf(uses));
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

const auxiliary = /^(is|are|was|were|did|does|do|has|have|had)$/;

/** "Is" in "is it rising", when the question names nothing that is or does something. */
export const openingVerb = ({ tokens }: TaggedQuestion): number[] =>
  auxiliary.test(tokens[0]?.text ?? '') ? [0] : [];

/** "Did it rise", also after "please", a comma or another sentence. */
export function asksYesNo({ tokens }: TaggedQuestion): boolean {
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

/** The same, with "can I", "does it" and "do we need" in front. */
export const isYesNo = (q: TaggedQuestion): boolean =>
  asksYesNo(q) ||
  /^(can|could|may|must|should|do|does|did|will|need)$/.test(q.tokens[0]?.text ?? '');

/** "Final" in "is the figure for June final?" */
export const statusAsked = (q: TaggedQuestion): string | undefined =>
  asksYesNo(q) ? q.tokens.find(({ text }) => statusWords.has(text))?.text : undefined;

/** The answer to it. The site only knows what the source says about its figures. */
export function verdictOn(status = '', points: readonly Point[]): string {
  const isDoubt = /^(provisional|preliminary|unconfirmed)$/.test(status);
  if (!isDoubt && !/^(final|confirmed)$/.test(status)) return '';
  const open = points.filter((point) => point.status === 'provisional').map(({ month }) => month);
  const [it, them] = points.length > 1 ? ['they are', 'all of them are'] : ['it is', 'it is'];
  if (!open.length) return `${isDoubt ? 'no, ' : ''}${it} not marked as provisional. `;
  const which =
    open.length < points.length ? `${formatPeriods(open)} ${open.length > 1 ? 'are' : 'is'}` : them;
  return `${isDoubt ? 'yes' : 'no'}, ${which} provisional. `;
}
