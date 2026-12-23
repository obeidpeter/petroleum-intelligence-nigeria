import type { Entity } from './types.ts';

export interface NairaRange {
  low: number;
  high: number;
}

/** The row of a fee table that a record names, or undefined when it does not exist. */
export const findFee = (
  fees: readonly Entity.FeeTable[],
  { table, row }: { table: string; row: string },
): Entity.FeeRow | undefined =>
  fees.find((item) => item.id === table)?.rows.find((item) => item.id === row);

/**
 * What one cost of a business route comes to. Returns undefined when there is no amount in naira: a
 * quote, a fee in dollars, or a fee whose amount depends on a condition.
 */
export function costRange(
  cost: Entity.Route['costs'][number],
  fees: readonly Entity.FeeTable[],
): NairaRange | undefined {
  if (cost.fee) {
    const row = findFee(fees, cost.fee);
    if (!row || row.amount === null || row.currency !== 'NGN') return undefined;
    const amount = row.amount * (cost.fee.quantity ?? 1);
    return { low: amount, high: amount };
  }
  const { low, high } = cost;
  return low === undefined || high === undefined ? undefined : { low, high };
}
