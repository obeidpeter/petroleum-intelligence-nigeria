import type { OperationValue } from '../../src/assistant/contract.ts';

/** "rank 3 highest", "difference down percent", "threshold above 1.7 million barrels". */
export function sayOperation(value: OperationValue): string {
  const { name, place, count, order, direction, against, percent, by, chart } = value;
  const { side, orEqual, limit } = value;
  const amount = typeof limit === 'object' ? [limit.value, limit.unit] : [limit];
  return [
    name,
    place && `place ${place}`,
    count,
    order,
    direction,
    against,
    percent && 'percent',
    by && `by ${by}`,
    chart && 'chart',
    side,
    orEqual && 'or equal',
    ...amount,
  ]
    .filter((part) => part !== undefined)
    .join(' ');
}
