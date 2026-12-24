// What the replies about change have in common.
import type { Block, Calculation, Draft, SeriesView } from '../../contract.ts';
import { compare, point } from '../../engine/index.ts';
import { textBlock } from '../../respond/blocks.ts';
import { changeBlock } from '../../respond/changes.ts';
import { headline, operationHeadline } from '../../respond/words.ts';
import { formatPeriods } from '../../../shared/periods.ts';
import type { Request } from './plan.ts';

/** The title starts with the measure, and the last block says what the measure is. */
export function replyFor(
  view: SeriesView,
  { remark = '' }: Request,
  reply: {
    operation: 'compare' | 'difference' | 'trend';
    when: string;
    said: string;
    remarks?: readonly string[];
    periods: readonly string[];
    blocks: readonly Block[];
    results: readonly Calculation[];
  },
): Draft {
  const { measure } = view;
  const { operation, when, said, remarks = [], periods, blocks, results } = reply;
  return {
    kind: 'answer',
    title: `${headline(measure.name, when)}: ${said}`,
    reading: [`${operationHeadline(operation, [measure], when)}.`, remark, ...remarks]
      .filter(Boolean)
      .join(' '),
    query: {
      intent: 'series',
      operation,
      measures: [measure.id],
      periods: periods.filter((month) => view.points.has(month)),
      entities: [],
    },
    blocks: [...blocks, textBlock('What it covers', measure.description)],
    results,
  };
}

/** A month has no figure. What there is comes under its own name, never in its place. */
export function missingText(
  view: SeriesView,
  request: Request,
  reply: Pick<Parameters<typeof replyFor>[2], 'operation' | 'periods' | 'results'>,
  known: readonly Block[] = [],
): Draft {
  const { periods } = reply;
  const absent = periods.filter((month) => !view.points.has(month));
  const said = absent.length
    ? `no figure for ${formatPeriods(absent)}`
    : 'no change, because there is no other month with a figure';
  const [before, last] = view.months.slice(-2);
  const blocks = [...known];
  if (before && last)
    blocks.push(
      changeBlock('Latest change', before, last, compare(point(view, before), point(view, last))),
    );
  const draft = replyFor(view, request, { ...reply, when: formatPeriods(periods), said, blocks });
  return {
    ...draft,
    kind: 'not_covered',
    title: `${view.measure.name}: ${said}`,
    query: { ...draft.query, periods: [...periods] },
  };
}
