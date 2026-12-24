// Crude oil before the first month of NUPRC's table. The Central Bank has the same figures, rounded,
// for some more years, so a question that reaches back further is about its series. The reply says so.
import { formatPeriod } from '../../shared/periods.ts';
import type { Context, Span, TaggedQuestion } from '../contract.ts';
import { hasWord, spansOf } from './span.ts';

const older = 'crude-cbn';

/** The question about the older series, or the same one when the newer one has all of its months. */
export function withOlder(q: TaggedQuestion, ctx: Context): TaggedQuestion {
  const [measure, another] = spansOf(q, 'measure');
  const [id = '', ...others] = measure?.value.ids ?? [];
  if (!measure || another || others.length || measure.value.partial) return q;
  // "What NUPRC printed for 2022" is not about the Central Bank.
  if (hasWord(q.tokens, /^(nuprc|commission|regulators?|jodi|satellites?|opec)$/)) return q;
  const isCrude = id === 'crude';
  // "Oil production" stands for oil and condensate, unless the site has only crude oil for the time.
  // Whether it passed a limit is another question for each of the two.
  const isOil =
    id === 'combined' &&
    !hasWord(q.tokens, /^(condensates?|liquids|combined)$/) &&
    !spansOf(q, 'operation').some(({ value }) => value.name === 'threshold');
  if (!isCrude && !isOil) return q;
  const [begins, first] = [id, older].map((own) => ctx.measures.get(own)?.first);
  if (!begins || !first || first >= begins) return q;

  const isEarlier = spansOf(q, 'period').some(({ value }) => {
    if (value.form !== 'month' && value.form !== 'span') return false;
    const [from, to] = value.form === 'month' ? [value.month, value.month] : [value.from, value.to];
    return /^\d/.test(from) && from < begins && (isCrude || to >= first);
  });
  if (!isEarlier && !(isCrude && hasOlderExtreme(q, begins, ctx))) return q;
  const because = `NUPRC’s own figures here begin in ${formatPeriod(begins)}. This is the Central Bank’s figure for crude oil without condensate, which begins in ${formatPeriod(first)}. The two are equal but for rounding.`;
  let isSaid = false;
  const spans = q.spans.map((span): Span => {
    if (span === measure) return { ...measure, value: { ...measure.value, ids: [older] } };
    if (span.type !== 'period' || isSaid) return span;
    const { value } = span;
    if (value.form !== 'month' && value.form !== 'span') return span;
    isSaid = true;
    return {
      ...span,
      value: { ...value, because: [value.because, because].filter(Boolean).join(' ') },
    };
  });
  return { ...q, spans };
}

/** "The lowest ever": the month may lie before the newer figures begin. */
function hasOlderExtreme(q: TaggedQuestion, begins: string, ctx: Context): boolean {
  const names = spansOf(q, 'operation').map(({ value }) => value.name);
  const isOpen = spansOf(q, 'period').every(({ value }) => value.form === 'all');
  if (!isOpen || names.length !== 1 || !/^(min|max)$/.test(names[0]!)) return false;
  const points = [...(ctx.measures.get(older)?.points.values() ?? [])];
  const sign = names[0] === 'max' ? 1 : -1;
  const [top] = points.sort((a, b) => sign * (b.value - a.value));
  return (top?.month ?? begins) < begins;
}
