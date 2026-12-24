// Checks that a reply keeps what its intent promised in Score.uses. Word accounting trusts that
// list, so an intent that names a span and then ignores it would give a wrong figure without a
// word. That is a mistake in the code, never in a question, and so it is thrown.
import type { Context, Draft, PeriodValue, Score, Span, TaggedQuestion } from '../contract.ts';
import { monthsAskedFor } from '../engine/index.ts';
import { spansOf, tokensOf } from '../taggers/span.ts';

const isAboutMeasures = ({ query, results = [] }: Draft): boolean =>
  query.measures.length > 0 || results.length > 0;

/** Whether a reply says anything about figures. Word accounting is then as strict as it can be. */
export const isAboutFigures = (draft: Draft): boolean =>
  isAboutMeasures(draft) ||
  (draft.blocks ?? []).some(
    (block) =>
      block.type === 'stat' ||
      block.type === 'calc' ||
      (block.type === 'table' && block.columns.some(({ kind }) => kind === 'number')),
  );

export function checkPromise(
  name: string,
  { uses, words = [] }: Score,
  draft: Draft,
  q: TaggedQuestion,
  { measures }: Context,
): void {
  const { query, results = [], blocks = [] } = draft;
  const demand = (condition: boolean, problem: string) => {
    if (!condition) throw new Error(`The intent "${name}": ${problem}`);
  };
  if (!isAboutMeasures(draft)) return;

  const claimed = new Set([...tokensOf(uses), ...words]);
  for (const span of spansOf(q, 'period'))
    demand(
      span.value.form !== 'unread' || !span.tokens.some((token) => claimed.has(token)),
      `it claims "${span.surface}", a time that was not read`,
    );
  // A question back is about what the measure or the month may be.
  if (draft.kind === 'clarify') return;

  const excluded = new Set(
    uses.flatMap((span) => (span.type === 'polarity' ? span.value.negates : [])),
  );
  const asked = new Set(results.flatMap((result) => result.asked));
  const kept = uses.filter((item) => !item.tokens.some((token) => excluded.has(token)));
  const left = spansOf({ spans: uses }, 'period').filter((span) => !kept.includes(span));
  // A change from June to September is worked out from these two, see `ends` in contract.ts. Two
  // times, such as two quarters, and two measures are compared in every month.
  const isChange =
    (query.operation === 'difference' || query.operation === 'compare') &&
    query.measures.length === 1 &&
    kept.filter(({ type }) => type === 'period').length === 1;
  for (const span of kept) {
    if (span.type === 'measure')
      demand(
        span.value.ids.some((id) => query.measures.includes(id)),
        `it uses "${span.surface}", which is not among the measures of its reply`,
      );
  }
  checkPeriods(kept.filter((span) => span.type === 'period'));
  for (const month of query.measures.length ? query.periods : [])
    demand(asked.has(month), `its reply is about ${month}, and no calculation is`);
  for (const block of blocks) {
    if (block.type !== 'stat' || !query.measures.length) continue;
    const { value, period } = block;
    demand(
      results.some((result) =>
        period === undefined
          ? result.value === value
          : result.points.some((it) => it.month === period && it.value === value),
      ),
      `the figure "${block.label}" comes from no calculation`,
    );
  }

  function checkPeriods(times: readonly Span<'period'>[]) {
    const lost = times.map(({ value, surface }) => {
      if (value.form !== 'month') return lostFrom(value);
      demand(query.periods.includes(value.month), `it uses "${surface}" and leaves that month out`);
      return [];
    });
    // "Gas since 2021 and crude in June": each measure has a time, and each time a measure.
    const isInTurn =
      times.length > 1 &&
      query.measures.length > 1 &&
      lost.every((own) => own.length < query.measures.length);
    for (const [at, own] of lost.entries())
      demand(
        isInTurn || !own.length,
        `it uses "${times[at]?.surface}" and leaves out ${own.join(', ')}`,
      );
  }

  /** The months of a time that no result has, for each measure that lacks some. */
  function lostFrom(value: PeriodValue): string[] {
    return query.measures.flatMap((id) => {
      const view = measures.get(id);
      if (!view) return [];
      // "2026 without June" is not about June.
      const without = new Set(
        left.flatMap((span) =>
          span.value.form === 'unread' ? [] : monthsAskedFor(span.value, view),
        ),
      );
      // "The last six months" of two measures may be the last ones that both have, and "now" too.
      const shared = view.months.filter((month) =>
        query.measures.every((other) => measures.get(other)?.points.has(month)),
      );
      const own = monthsAskedFor(value, view);
      const count = value.form === 'last' ? value.count : value.form === 'latest' ? 1 : 0;
      const isShared = count > 0 && !own.every((month) => asked.has(month));
      const all = (isShared ? shared.slice(-count) : own).filter((month) => !without.has(month));
      const ends =
        value.form === 'span' && value.ends
          ? value.ends.flatMap((end) => monthsAskedFor(end, view))
          : [all[0], all.at(-1)];
      const lost = (isChange && /^(span|last)$/.test(value.form) ? ends : all).filter(
        (month) => month && view.points.has(month) && !asked.has(month),
      );
      return lost.length ? `${lost.join(', ')} of ${id}` : [];
    });
  }
}
