import { oncePer } from './once.ts';
import type { DeepReadonly, Entity } from './types.ts';

type Route = DeepReadonly<Entity.Route>;
type FeeTable = DeepReadonly<Entity.FeeTable>;
type Cost = Route['costs'][number];
export type Currency = Entity.FeeRow['currency'];
export interface NairaRange {
  low: number;
  high: number;
}
export interface Amount extends NairaRange {
  currency: Currency;
}
/** A row of a fee table. */
export interface FeeName {
  table: string;
  row: string;
}

export const sameFee = (a: FeeName, b: FeeName): boolean => a.table === b.table && a.row === b.row;

const feeIndex = oncePer((fees: readonly FeeTable[]) => {
  const tables = new Map<string, ReadonlyMap<string, FeeTable['rows'][number]>>();
  for (const table of fees) tables.set(table.id, new Map(table.rows.map((row) => [row.id, row])));
  return tables;
});

/** The row of a fee table that a record names, or undefined when it does not exist. */
export const findFee = (
  fees: readonly FeeTable[],
  { table, row }: FeeName,
): FeeTable['rows'][number] | undefined => feeIndex(fees).get(table)?.get(row);

/** The rows of a fee table that are paid together: how the id of the fee and of its charge end. */
const endings = [
  ['', '-processing'],
  ['-fee', '-service-charge'],
] as const;

/** The processing or service charge that is paid with a fee, or the fee that goes with a charge. */
export function partnerOf({ table, row }: FeeName, fees: readonly FeeTable[]): FeeName | undefined {
  return endings
    .flatMap(([fee, charge]) => {
      if (row.endsWith(charge)) return row.slice(0, -charge.length) + fee;
      return row.endsWith(fee) ? row.slice(0, row.length - fee.length) + charge : [];
    })
    .map((name) => ({ table, row: name }))
    .find((name) => findFee(fees, name));
}

/**
 * What one cost of a business route comes to. Returns undefined when there is no amount: a quote, or
 * a fee whose amount depends on a condition.
 */
export function costAmount(cost: Cost, fees: readonly FeeTable[]): Amount | undefined {
  if (cost.fee) {
    const row = findFee(fees, cost.fee);
    if (!row || row.amount === null) return undefined;
    const amount = row.amount * (cost.fee.quantity ?? 1);
    return { currency: row.currency, low: amount, high: amount };
  }
  const { low, high } = cost;
  return low === undefined || high === undefined ? undefined : { currency: 'NGN', low, high };
}

/** What one cost comes to in naira. Returns undefined for a fee in dollars as well. */
export function costRange(cost: Cost, fees: readonly FeeTable[]): NairaRange | undefined {
  const amount = costAmount(cost, fees);
  return amount?.currency === 'NGN' ? { low: amount.low, high: amount.high } : undefined;
}

/** True for a cost that `startup` counts: an allowance or a price, and no fee set by law. */
export const isInTotal = ({ basis, optional }: Cost): boolean => basis !== 'statutory' && !optional;

// ---------- A whole route ----------

/** The picked options of each choice, by the id of the choice. */
export type Picked = Readonly<Record<string, readonly string[]>>;

export interface CostLine {
  cost: Cost;
  /** Absent when the amount is not known. */
  amount?: Amount;
}

export interface RouteCosts {
  /** The costs that apply to everyone who picks these options. */
  included: CostLine[];
  /** The costs that the regulator asks for only in some cases. They are not in the totals. */
  optional: CostLine[];
  /** The included costs whose amount is not known, so the totals leave them out. */
  withoutAmount: CostLine[];
  /** One total for each currency. Naira and dollars are never added together. */
  totals: Amount[];
}

/** The options that a route begins with. */
export const startOptions = ({ choices = [] }: Route): Picked =>
  Object.fromEntries(choices.map(({ id, start }) => [id, start]));

/** One total for each currency in the lines, naira first. A line without an amount adds nothing. */
export function addUp(lines: readonly Pick<CostLine, 'amount'>[]): Amount[] {
  const totals: Record<Currency, Amount | undefined> = { NGN: undefined, USD: undefined };
  for (const { amount } of lines) {
    if (!amount) continue;
    const { currency, low, high } = amount;
    const sum = totals[currency] ?? { currency, low: 0, high: 0 };
    totals[currency] = { currency, low: sum.low + low, high: sum.high + high };
  }
  return Object.values(totals).filter((total) => total !== undefined);
}

/**
 * Adds up a route for the picked options. A choice that is not in `picked` keeps the options it
 * begins with.
 */
export function routeCosts(
  route: Route,
  fees: readonly FeeTable[],
  picked: Picked = {},
): RouteCosts {
  const options = { ...startOptions(route), ...picked };
  const lines = route.costs
    .filter(({ when }) => !when || options[when.choice]?.includes(when.option))
    .map((cost): CostLine => {
      const amount = costAmount(cost, fees);
      return amount ? { cost, amount } : { cost };
    });
  const included = lines.filter(({ cost }) => !cost.optional);
  return {
    included,
    optional: lines.filter(({ cost }) => cost.optional),
    withoutAmount: included.filter(({ amount }) => !amount),
    totals: addUp(included),
  };
}
