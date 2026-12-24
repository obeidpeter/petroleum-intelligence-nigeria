// A month that another figure names: "gas exports in the month with the most flaring" is about gas
// exports in December 2024. The words become the time of the question, so that every intent can work
// with it.
import type { Context, Question, Span } from '../contract.ts';
import { max, min, monthsAskedFor } from '../engine/index.ts';
import { nameInText, resultText } from '../respond/words.ts';
import { formatPeriod } from '../../shared/periods.ts';
import { range, spanOf, spansOf } from './span.ts';

/** Where "in the month with the highest" or "when it peaked" begins. */
const opening = /^(.* )?(?=(in|during|for|of) ((the|same) )*month )|^.+ (?=when )/;

export function withNamedMonths(question: Question, spans: Span[], context: Context): Span[] {
  const all = { spans };
  const operations = spansOf(all, 'operation').filter(({ value }) => value.name !== 'list');
  const [extreme, ...others] = operations;
  const [found] = opening.exec(question.tokens.map(({ text }) => text).join(' ')) ?? [];
  const isOne = extreme && /^m(ax|in)$/.test(extreme.value.name) && !others.length;
  const measures = spansOf(all, 'measure');
  if (!isOne || found === undefined || measures.length < 2) return spans;
  const at = found.split(' ').length - 1;
  const own = measures.find(({ start }) => start >= at);
  const view = context.measures.get(own?.value.ids.length === 1 ? (own.value.ids[0] ?? '') : '');
  // "In the same month that" names no time.
  const [period, ...more] = spansOf(all, 'period').filter(
    ({ start }) => start < at || start > at + 3,
  );
  if (!own || extreme.end <= at || /^(month|unread)$/.test(period?.value.form ?? '')) return spans;

  const { label = '' } = period?.value.form === 'span' ? period.value : {};
  const isLowest = extreme.value.name === 'min';
  const placed = view && (isLowest ? min : max)(view, monthsAskedFor(period?.value, view));
  const months = more.length ? [] : (placed?.months ?? []);
  const ends = [own, extreme].map(({ end }) => end);
  const tokens = [...range(at, Math.max(...ends)), ...(period?.tokens ?? [])];
  const rest = spans.filter((span) => !span.tokens.every((token) => tokens.includes(token)));
  return [
    ...rest,
    ...(months.length ? months : [undefined]).map((month) =>
      spanOf(
        question,
        'period',
        tokens,
        view && placed && month
          ? {
              form: 'month',
              month,
              because: `${formatPeriod(month)} had the ${isLowest ? 'lowest' : 'highest'} figure for ${nameInText(view.measure)}${label && ` in ${label}`}, ${resultText(placed)}.`,
            }
          : { form: 'unread' },
      ),
    ),
  ].sort((a, b) => a.start - b.start);
}
