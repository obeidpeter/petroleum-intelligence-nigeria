// Complete questions for the options of a question back. The assistant understands each of them.
import { formatCount } from '../../shared/format.ts';
import type { Measure } from '../../shared/measures.ts';
import type { OperationValue, PeriodValue } from '../contract.ts';
import { amountText, listOf, nameInText, placeText, upperFirst, whenText } from './words.ts';

export interface Asked {
  periods: readonly PeriodValue[];
  /** The periods that are left out: "2025 without June". */
  without?: readonly PeriodValue[];
  tasks: readonly OperationValue[];
  by?: 'quarter' | 'year';
}

/** The order that a highest, a lowest or a ranking asks for. */
export const orderOf = (task?: OperationValue): 'highest' | 'lowest' =>
  task?.order ?? (task?.name === 'min' ? 'lowest' : 'highest');

/** The operation of a reply about the first in this order. */
export const extremeOf = (order: 'highest' | 'lowest') => (order === 'highest' ? 'max' : 'min');

/** "At least 1.7 million barrels a day", "above their average". */
export const limitText = ({ side = 'above', orEqual }: OperationValue, amount: string): string =>
  `${orEqual ? (side === 'above' ? 'at least' : 'at most') : side} ${amount}`;

/**
 * What the question asks, about one measure. Undefined for several calculations that do not fit in
 * one sentence.
 */
export function questionAbout(
  measure: Pick<Measure, 'shortName'>,
  { periods, without = [], tasks, by }: Asked,
): string | undefined {
  const when = [
    listOf(periods.map(whenText).filter(Boolean)),
    listOf(without.map((period) => whenText(period).replace(/^in /, ''))),
  ];
  const name = nameInText(measure);
  const end = `${when[0] && ` ${when[0]}`}${when[1] && ` without ${when[1]}`}`;
  const [task, ...others] = tasks;
  if (!task) return by ? `${upperFirst(name)} by ${by}${end}` : `What was ${name}${end}?`;
  const isNamed = tasks.every((item) => /^(max|min|mean|sum)$/.test(item.name));
  if (by ? others.length || /^(range|threshold)$/.test(task.name) : others.length && !isNamed)
    return undefined;
  const { limit, count, place } = task;
  const [unit, order] = [by ?? 'month', orderOf(task)];
  if (task.name === 'range')
    return `What is the gap between the highest and the lowest month for ${name}${end}?`;
  if (task.name === 'threshold')
    return `How many months were ${limitText(task, typeof limit === 'object' ? amountText(limit.value, limit.unit) : 'average')} for ${name}${end}?`;
  if (count) return `What are the ${formatCount(count, `${order} ${unit}`)} for ${name}${end}?`;
  if (task.name === 'rank' && !place) return `Rank the ${unit}s by ${name}${end}, ${order} first`;
  if (!isNamed || (!others.length && /^m(ax|in)$/.test(task.name)))
    return `Which ${unit} had the ${placeText(place ?? 1, order)} ${name}${end}?`;
  const words = tasks.map(
    (item) => ({ mean: 'average', sum: 'total' })[item.name as 'sum'] ?? orderOf(item),
  );
  return `What is the ${listOf(words)} ${name}${by ? ` by ${by}` : ''}${end}?`;
}
