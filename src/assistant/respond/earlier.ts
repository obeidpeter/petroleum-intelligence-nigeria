import { addMonths, formatPeriod, formatPeriodSpan } from '../../shared/periods.ts';
import type { Block, Context, Draft, TaggedQuestion } from '../contract.ts';
import { spansOf } from '../taggers/span.ts';
import { prose } from './blocks.ts';

/**
 * "Did output ever pass 2 million barrels since 2010?" A no for the months that there are says
 * nothing about the years before them, so an answer first says which months it leaves out.
 */
export function notCounted(q: TaggedQuestion, draft: Draft, ctx: Context): Block | undefined {
  if (draft.kind !== 'answer') return undefined;
  const firsts = draft.query.measures.flatMap((id) => ctx.measures.get(id)?.first ?? []);
  const [begins = ''] = firsts.sort();
  // For a time that lies wholly before the figures there is no answer.
  const starts = spansOf(q, 'period').flatMap(({ value }) =>
    value.form === 'span' && value.from < begins && (value.to === 'latest' || value.to >= begins)
      ? value.from
      : [],
  );
  const [start] = starts.sort();
  if (!start) return undefined;
  const before = formatPeriodSpan(start, addMonths(begins, -1));
  return prose(
    'Not counted',
    `The figures here begin in ${formatPeriod(begins)}, so this says nothing about ${before}.`,
  );
}
