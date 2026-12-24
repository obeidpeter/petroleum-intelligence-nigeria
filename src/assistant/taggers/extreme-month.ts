// A month that another figure names: "gas exports in the month with the most flaring" is about gas
// exports in December 2024. The words become the time of the question, so that every intent can work
// with it.
import type { Context, Question, Span } from '../contract.ts';
import { monthsAskedFor, nth, point, rank } from '../engine/index.ts';
import { nameInText, placeText, textOf } from '../respond/words.ts';
import { formatPeriod } from '../../shared/periods.ts';
import { judged } from './judgement.ts';
import { range, spanOf, spansOf } from './span.ts';

/** "When was it highest" is a question itself, and "when it was highest" names a month. */
const asking = /^(was|were|is|did|does|do|has|had|will|can|should)$/;

export function withNamedMonths(q: Question, spans: Span[], ctx: Context): Span[] {
  const all = { spans };
  const [extreme, ...others] = spansOf(all, 'operation').filter(
    ({ value }) => value.name !== 'list',
  );
  const { name, place = 1, count } = extreme?.value ?? {};
  const measures = spansOf(all, 'measure');
  const isOne = !others.length && /^(max|min|rank)$/.test(name ?? '');
  if (!extreme || !isOne || measures.length < 2) return spans;

  const at = openingOf(q, extreme.tokens);
  // "When oil was highest, how much gas was exported": the figure of the clause comes first.
  const own = measures.find(({ start }) => start >= at);
  const isAsked = (span: Span) => span !== own && (span.start < at || span.start >= extreme.end);
  if (at < 0 || !own || !measures.some(isAsked)) return spans;
  const view = ctx.measures.get(own.value.ids.length === 1 ? (own.value.ids[0] ?? '') : '');
  // "In the same month that" names no time.
  const [period, ...more] = spansOf(all, 'period').filter(
    ({ start }) => start < at || start > at + 3,
  );
  if (/^(month|unread)$/.test(period?.value.form ?? '')) return spans;

  const { label = '' } = period?.value.form === 'span' ? period.value : {};
  // Which month is the worst depends on the figure of the clause alone.
  const [, meant = extreme] = judged([own, extreme], ctx) as [Span, typeof extreme];
  const size = /min|lowest/.test(meant.value.order ?? meant.value.name) ? 'lowest' : 'highest';
  const asked = view ? monthsAskedFor(period?.value, view) : [];
  const placed = view && nth(view, asked, place, size);
  const clause = range(at, Math.max(own.end, extreme.end));
  // "In the month before the highest" is another month.
  const isOther = clause.some((index) => /^(before|after|not)$/.test(q.tokens[index]?.text ?? ''));
  const top = view && count && rank(view, asked, count, size).ranked.map(({ month }) => month);
  const months = more.length || isOther ? [] : ((top || placed?.months) ?? []);
  const tokens = [...clause, ...extreme.tokens, ...(period?.tokens ?? [])];
  const rest = spans.filter((span) => !span.tokens.every((token) => tokens.includes(token)));
  return [
    ...rest,
    ...(months.length ? months : [undefined]).map((month) =>
      spanOf(
        q,
        'period',
        tokens,
        view && placed && month
          ? {
              form: 'month',
              month,
              because: `${formatPeriod(month)} had ${count ? `one of the ${count}` : 'the'} ${placeText(place, size)} figure${count ? 's' : ''} for ${nameInText(view.measure)}${label && ` in ${label}`}, ${textOf(point(view, month))}.`,
            }
          : { form: 'unread' },
      ),
    ),
  ].sort((a, b) => a.start - b.start);
}

/**
 * Where "in the month with the highest", "in the second best month for" or "when it peaked" begins.
 * Below zero when the highest month itself is asked for.
 */
function openingOf({ tokens }: Question, own: readonly number[]): number {
  const is = (at: number, words: RegExp) => words.test(tokens[at]?.text ?? '');
  for (const { index } of tokens.filter(({ text }) => /^months?$/.test(text))) {
    let at = index - 1;
    while (own.includes(at) || is(at, /^(the|same|very|single)$/)) at--;
    if (is(at, /^(in|during|for|of|at)$/)) return at;
  }
  return tokens.findIndex(({ index }) => is(index, /^when$/) && !is(index + 1, asking));
}
