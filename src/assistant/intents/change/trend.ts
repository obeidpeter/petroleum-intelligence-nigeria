// Replies about a figure over time: everything between two months, the latest movement, and the
// change of every month or the largest of these.
import type { Draft, SeriesView } from '../../contract.ts';
import { compare, newest, point, stepsOf, trend, type Step } from '../../engine/index.ts';
import { statsOf } from '../../respond/blocks.ts';
import {
  changeBlocks,
  countText,
  judged,
  lengthNote,
  movement,
  stepsTable,
  totalBlock,
} from '../../respond/changes.ts';
import { changeText, fromTo, listOf } from '../../respond/words.ts';
import { addMonths, formatPeriod, periodRange } from '../../../shared/periods.ts';
import type { PlanOf, Request } from './plan.ts';
import { missingText, replyFor } from './say.ts';
import { unique } from '../../../shared/unique.ts';

/** The first and the last month, the highest and the lowest, and how often the figure rose. */
export function overSpan(view: SeriesView, { months }: PlanOf<'span'>, request: Request): Draft {
  const whole = trend(view, months);
  const { from, to } = whole;
  if (!from || !to)
    return missingText(
      view,
      request,
      { operation: 'trend', periods: months, results: [whole] },
      statsOf(view, months),
    );
  const percentFirst = request.percent;
  return replyFor(view, request, {
    operation: 'trend',
    when: fromTo(from.month, to.month),
    said: whole.value
      ? judged(changeText(whole, { percentFirst }), whole, request)
      : 'the last month is the same as the first',
    periods: months,
    blocks: [
      ...changeBlocks('First to last month', from.month, to.month, whole, percentFirst),
      ...statsOf(view, [from.month, to.month]),
      ...(request.total ? [totalBlock(view, months)] : []),
      ...movement(view, months),
    ],
    results: [whole],
  });
}

/** "Is it rising": the latest month against the one before it, and against a year before. */
export function present(view: SeriesView, _plan: PlanOf<'now'>, request: Request): Draft {
  const month = view.latest as string;
  const yearBefore = addMonths(month, -12);
  const periods = periodRange(yearBefore, month).filter((it) => it >= (view.first ?? ''));
  const whole = trend(view, periods);
  const others = unique([view.months.at(-2) ?? '', yearBefore]);
  const changes = others
    .filter((other) => view.points.has(other))
    .map((other) => ({ other, change: compare(point(view, other), newest(view)) }));
  const [first, second] = changes;
  if (!first)
    return missingText(view, request, { operation: 'trend', periods: [month], results: [whole] });
  const said = changes.map(
    ({ other, change }) =>
      `${changeText(change, { percentFirst: request.percent })} on ${formatPeriod(other)}`,
  );
  // Up on the month and down on the year is neither a yes nor a no.
  const isMixed = second && second.change.direction !== first.change.direction;
  return replyFor(view, request, {
    operation: 'trend',
    when: formatPeriod(month),
    said: isMixed ? listOf(said, 'but') : judged(listOf(said), first.change, request),
    periods,
    blocks: [
      ...changes.flatMap(({ other, change }) =>
        changeBlocks(`On ${formatPeriod(other)}`, other, month, change, request.percent),
      ),
      ...statsOf(view, [month, ...others]),
      ...(request.total ? [totalBlock(view, [month])] : []),
      ...movement(view, periods),
    ],
    results: [whole, ...changes.map(({ change }) => change)],
  });
}

const nouns = { up: 'rise', down: 'fall', any: 'change' };

export function byMonth(
  view: SeriesView,
  { months, largest, isWithin, isYearly }: PlanOf<'steps'>,
  request: Request,
): Draft {
  const { percent, claim, isEvery, isYesNo } = request;
  const all = isYearly
    ? stepsOf(view, months, 12)
    : stepsOf(view, isWithin ? months.slice(1) : months);
  const before = isYearly ? 'on the same month a year before' : 'on the month before';
  const [start, end] = [all[0], all.at(-1)];
  // Months before the first one are used, but nobody asked for them.
  const basis = {
    ...trend(view, [...months, ...all.map(({ from }) => from.month)]),
    asked: months,
  };
  if (!start || !end)
    return missingText(
      view,
      request,
      { operation: 'difference', periods: months, results: [basis] },
      statsOf(view, months),
    );
  const sizeOf = (step: Step) =>
    Math.abs((percent && step.unit !== '%' ? step.percent : step.value) ?? 0);
  const isWanted = ({ direction, value }: Step) =>
    largest === 'up' || largest === 'down' ? direction === largest : value;
  const ranked = all.filter(isWanted).sort((a, b) => sizeOf(b) - sizeOf(a));
  const top = ranked.filter((step) => sizeOf(step) === sizeOf(ranked[0] as Step));
  const count = (way: string) => all.filter(({ direction }) => direction === way).length;
  const noun = nouns[largest ?? 'any'];
  const range = start === end ? formatPeriod(end.to.month) : fromTo(start.to.month, end.to.month);
  // "Did it rise every month?"
  const isTrue = isEvery && isYesNo && claim ? count(claim) === all.length : undefined;
  const verdict = isTrue === undefined ? '' : isTrue ? 'yes, ' : 'no, ';
  const names = listOf(top.map(({ to }) => formatPeriod(to.month)));
  return replyFor(view, request, {
    operation: 'difference',
    when: largest ? `largest ${noun} ${before}, ${range}` : range,
    said: !largest
      ? `${verdict}${countText(all.length, count('up'), count('down'))} ${before}`
      : top[0]
        ? `${names}, ${changeText(top[0], { percentFirst: percent })}`
        : 'there was none',
    periods: months,
    blocks: [
      ...top.slice(0, 3).flatMap((step) => {
        const [from, to] = [step.from.month, step.to.month];
        return [
          ...changeBlocks(`Largest ${noun}`, from, to, step, percent),
          ...statsOf(view, [from, to]),
        ];
      }),
      largest && top.length
        ? stepsTable(`The largest ${noun}s`, view, ranked.slice(0, 5))
        : stepsTable(`Change ${before}`, view, all),
      ...lengthNote(view, months),
    ],
    results: [{ ...basis, ...(top.length && { months: top.map(({ to }) => to.month) }) }],
  });
}
