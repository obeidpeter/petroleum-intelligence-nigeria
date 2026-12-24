// The months above or below a figure: "how many months were above 1.7 million barrels a day".
import { formatPeriods } from '../../../shared/periods.ts';
import type { OperationValue } from '../../contract.ts';
import { collect, nth } from '../../engine/index.ts';
import { calcOf, statOf, textBlock, viewTable } from '../../respond/blocks.ts';
import type { Limit } from '../../respond/limits.ts';
import { limitText } from '../../respond/questions.ts';
import { resultText, upperFirst } from '../../respond/words.ts';
import type { Part } from './parts.ts';

export function thresholdPart(
  task: OperationValue,
  { view, value: limit, text, note = '' }: Limit,
  months: readonly string[],
): Part {
  const basis = collect(view, months);
  const isAbove = task.side !== 'below';
  const found = basis.points.filter(
    ({ value }) => (task.orEqual && value === limit) || (isAbove ? value > limit : value < limit),
  );
  const [count, of] = [found.length, basis.points.length];
  const than = limitText(task, text);
  const nearest = nth(view, months, 1, isAbove ? 'highest' : 'lowest');
  const own = found.map(({ month }) => month);
  const result = {
    ...basis,
    value: count,
    unit: count === 1 ? 'month' : 'months',
    digits: 0,
    months: own,
  };
  return {
    operation: 'compare',
    text:
      of === 1
        ? `${resultText(nearest)}, which is ${count ? '' : 'not '}${than}`
        : `${count === of ? `all ${of} months were` : `${count || 'none'} of the ${of} months ${count > 1 ? 'were' : 'was'}`} ${than}`,
    blocks:
      of === 1
        ? [
            ...basis.points.map((point) => statOf(view.measure, point)),
            ...(note ? [textBlock('Compared with', note)] : []),
          ]
        : [
            calcOf(
              'Months',
              `${count ? `${upperFirst(than)}: ${formatPeriods(own)}.` : `The ${isAbove ? 'highest' : 'lowest'} was ${resultText(nearest)} in ${formatPeriods(nearest.months)}.`} ${note}`.trim(),
              result,
            ),
            ...(count ? [viewTable(upperFirst(than), view, own)] : []),
          ],
    results: [result, nearest],
  };
}
