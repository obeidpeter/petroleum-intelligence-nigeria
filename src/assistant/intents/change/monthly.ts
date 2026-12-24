// "Was it higher in 2025 than in 2024 every month?": each month against the same one of the other
// time. An average of the two would hide the months that say no.
import type { Draft, SeriesView } from '../../contract.ts';
import { compare, point } from '../../engine/index.ts';
import { everyMonthText, timesTable } from '../../respond/changes.ts';
import type { PlanOf, Request } from './plan.ts';
import { missingText, replyFor } from './say.ts';

export function eachMonth(
  view: SeriesView,
  { groups, subject }: PlanOf<'each'>,
  request: Request,
): Draft {
  const { claim } = request;
  const [own, other] = subject.name === groups[0].name ? groups : groups.toReversed();
  const pairs = (own?.months ?? []).map((month, at) => {
    const beside = other?.months[at] ?? '';
    return { month, change: compare(point(view, beside), point(view, month)) };
  });
  const periods = groups.flatMap(({ months }) => months);
  const results = pairs.map(({ change }) => change);
  const operation = 'compare';
  const known = pairs.filter(({ change }) => change.value !== null);
  if (!known.length) return missingText(view, request, { operation, periods, results });
  const monthsOf = (list: typeof pairs) => list.map(({ month }) => month);
  return replyFor(view, request, {
    operation,
    when: `each month of ${own?.name} against ${other?.name}`,
    said: everyMonthText(
      claim === 'up' ? 'higher' : 'lower',
      monthsOf(known),
      monthsOf(known.filter(({ change }) => change.direction !== claim)),
    ),
    remarks: known.length < pairs.length ? ['Months without a figure in both are left out.'] : [],
    periods,
    blocks: [
      timesTable(
        `${own?.name}, and the change on the month in ${other?.name}`,
        view,
        known.map(({ month, change }) => ({
          name: month,
          value: view.points.get(month)?.value ?? null,
          change,
        })),
      ),
    ],
    results,
  });
}
