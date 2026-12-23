// A small first version: it reads "latest" and single months. Everything else that looks like time
// becomes an "unread" period, which stops an answer. The full version replaces this file and keeps
// PeriodValue in contract.ts.
import { addMonths, monthNames, toPeriod } from '../../../shared/periods.ts';
import type { Context, Question, Span, Tagger, Token } from '../../contract.ts';
import { timeWords } from '../../lexicon/words.ts';
import { range, spanOf } from '../span.ts';

const latestWords = new Set(['latest', 'newest', 'current', 'currently', 'now']);
/** 1 to 12 by name, by the first three letters, and by "sept". */
const monthNumbers = new Map<string, number>([
  ...monthNames.flatMap((name, index): [string, number][] => [
    [name.toLowerCase(), index + 1],
    [name.slice(0, 3).toLowerCase(), index + 1],
  ]),
  ['sept', 9],
]);
const isYear = ({ number }: Token) => number !== undefined && number >= 1900 && number < 2100;

const periods: Tagger = {
  words: [...monthNames, 'latest', 'newest', 'current', 'currently', 'recent'],

  tag(question, context) {
    const { tokens } = question;
    const spans: Span[] = [];
    for (let at = 0; at < tokens.length;) {
      const span =
        readLatest(question, at) ??
        readNumericMonth(question, at) ??
        readNamedMonth(question, at, context) ??
        readUnknown(question, at);
      if (span) spans.push(span);
      at = span?.end ?? at + 1;
    }
    return spans;
  },
};
export default periods;

function readLatest(question: Question, at: number): Span | undefined {
  const [word, next] = [question.tokens[at]?.text ?? '', question.tokens[at + 1]?.text];
  const length = latestWords.has(word) ? 1 : word === 'most' && next === 'recent' ? 2 : 0;
  return length
    ? spanOf(question, 'period', range(at, at + length), { form: 'latest' })
    : undefined;
}

/** "2026-04", "4/2026" and "04/2026". */
function readNumericMonth(question: Question, at: number): Span | undefined {
  const [first, second, third] = question.tokens.slice(at, at + 3);
  if (!first || !second || !/^[-/]$/.test(second.gap)) return undefined;
  // "1-6-2026" and "2026-04-01" are days.
  if (/^[-/]$/.test(third?.gap ?? '') || /^[-/]$/.test(first.gap)) return undefined;
  const [year, month] = isYear(first) ? [first, second] : [second, first];
  if (!isYear(year) || !/^(0?[1-9]|1[0-2])$/.test(month.text)) return undefined;
  return monthSpan(question, at, at + 2, Number(year.text), Number(month.text));
}

function readNamedMonth(question: Question, at: number, { now }: Context): Span | undefined {
  const token = question.tokens[at];
  const month = monthNumbers.get(token?.text ?? '');
  if (!token || !month || (month === 5 && isVerb(question, at))) return undefined;
  const next = question.tokens[at + 1];
  if (next && isYear(next)) return monthSpan(question, at, at + 2, Number(next.text), month);
  // Without a year, the last month of that name that has begun.
  const today = now.slice(0, 7);
  const year = Number(today.slice(0, 4));
  const period = toPeriod(year, month);
  return spanOf(question, 'period', [at], {
    form: 'month',
    month: period > today ? addMonths(period, -12) : period,
  });
}

/** "May I see", "how may barrels" (for "many") and "may have been" are not the month. */
function isVerb({ tokens }: Question, at: number): boolean {
  const [before, after] = [tokens[at - 1]?.text ?? '', tokens[at + 1]?.text ?? ''];
  return (
    /^(how|what|which|who|where|when|why|i|we|you|it|they|this|that)$/.test(before) ||
    /^(i|we|you|he|she|it|they|be|have|not|also|well)$/.test(after)
  );
}

const monthSpan = (question: Question, start: number, end: number, year: number, month: number) =>
  // The site has no months before 2000 or after 2099.
  spanOf(
    question,
    'period',
    range(start, end),
    year >= 2000 ? { form: 'month', month: toPeriod(year, month) } : { form: 'unread' },
  );

function readUnknown(question: Question, at: number): Span | undefined {
  const before = question.tokens[at - 1]?.text ?? '';
  const token = question.tokens[at] as Token;
  // "Per day", "a day" and "daily" belong to a unit.
  if (token.text === 'daily' || (token.text === 'day' && /^(per|a|each|every)$/.test(before)))
    return undefined;
  const looksLikeTime = (word: string) =>
    timeWords.has(word) || /^(q[1-4]|h[12]|[1-4]q|(19|20)\d\ds?)$/.test(word);
  const isTime =
    looksLikeTime(token.text) ||
    token.candidates?.some((word) => looksLikeTime(word.toLowerCase()));
  return isTime ? spanOf(question, 'period', [at], { form: 'unread' }) : undefined;
}
