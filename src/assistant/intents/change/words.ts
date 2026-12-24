// The times and the small words in a question about change.
import type { SeriesView, Span, TaggedQuestion } from '../../contract.ts';
import { monthsAskedFor } from '../../engine/index.ts';
import { wordBefore } from '../claims.ts';
import { addMonths, formatPeriods, spanName } from '../../../shared/periods.ts';
import type { Group, Request } from './plan.ts';

/** Words that no tagger has, so that a misspelt one is still read. */
export const ownWords = ['showing', 'draw'];

export interface Time extends Group {
  span: Span<'period'>;
  /** The words name one month, and not everything from it on. */
  isMonth: boolean;
  /** The word that opens the time: "than in June", "since June". */
  opening: string;
}

export function timeOf(question: TaggedQuestion, span: Span<'period'>, view: SeriesView): Time {
  const { value, start } = span;
  const months = monthsAskedFor(value, view);
  const own = question.tokens[start]?.text ?? '';
  return {
    span,
    months,
    isMonth: /^(month|latest|before-latest)$/.test(value.form),
    name: value.form === 'span' && value.label ? value.label : formatPeriods(months),
    opening: /^(from|since|over|after)$/.test(own) ? own : wordBefore(question, start),
  };
}

export const inOrder = (groups: readonly Group[]): Group[] =>
  groups.toSorted((a, b) => ((a.months[0] ?? '') < (b.months[0] ?? '') ? -1 : 1));

/** As long a time, so many months earlier or later. */
export function shifted(months: readonly string[], by: number): Group {
  const own = months.map((month) => addMonths(month, by));
  return { months: own, name: spanName(own) };
}

const chartWords =
  /^(showing|draw|give|me|make|create|generate|download|line|bar|moved|went|changed)$/;

/** Words that go with a word that the reply uses. */
export function sideWords(
  { tokens }: TaggedQuestion,
  { chart, which, times }: Pick<Request, 'chart' | 'which'> & { times: readonly Time[] },
): number[] {
  const from = times.filter(({ opening }) => opening === 'from').map(({ span }) => span.start);
  return tokens.flatMap(({ index, text }) =>
    (chart && chartWords.test(text)) ||
    // "Which month had more, July or August".
    (which && /^(month|quarter|year)$/.test(text)) ||
    // "The change from the previous month".
    (text === 'from' && (from.includes(index + 1) || from.includes(index + 2)))
      ? index
      : [],
  );
}
