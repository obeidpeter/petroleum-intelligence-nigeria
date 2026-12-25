// Works out a business route for what the reader picked: which steps apply, what each one costs, and
// what the fees come to in the first year and in each later one. Everything is from the records, and
// a fee that they do not explain is said to be open, never left out.
import {
  addUp,
  costAmount,
  findFee,
  partnerOf,
  routeCosts,
  sameFee,
  startOptions,
  type Amount,
  type CostLine,
  type FeeName,
  type Picked,
} from '../../../shared/costs.ts';
import type { RecordOf, Site } from '../../lib/site.ts';

export type Route = RecordOf<'routes'>;
export type Permit = Route['permits'][number];
type Payment = NonNullable<Route['unconfirmed']>[number];
type Fees = Site['fees'];
/** A row of a fee table, and how many times it is paid. */
type Fee = NonNullable<Route['costs'][number]['fee']>;

/** One thing that is paid for. */
export interface Line {
  /** Different for every line of a route. */
  id: string;
  label: string;
  note?: string;
  /** Absent when no document gives it, or when it has to be quoted. */
  amount?: Amount;
  /** The row of a fee table behind it. A cost that no law sets has none. */
  fee?: Fee;
  /** The source of a price that somebody published. */
  source?: string;
  /** The step that explains it, when the step does not name the fee itself. */
  step?: string;
}

export interface Step {
  permit: Permit;
  /** What this step costs. Empty when no document names a fee. */
  lines: readonly (Line & { optional: boolean })[];
}

export interface Plan {
  steps: readonly Step[];
  /** The licences that the business stands on, for these picks. */
  main: readonly Permit[];
  /** Who grants them, each once. */
  authorities: readonly string[];
  /** Fees that the law sets and that everyone with these picks pays, with one total a currency. */
  law: readonly Line[];
  lawTotals: readonly Amount[];
  /** What is asked for only in some cases. It is in no total. */
  optional: readonly Line[];
  /** What the law asks for, without a word on whether this business is charged. In no sum. */
  unconfirmed: readonly Payment[];
  /** Fees that no step explains. They are in the sums like the others. */
  unplaced: readonly (Line & { optional: boolean })[];
  /** What a supplier has to quote. */
  quotes: readonly Line[];
  /** Our own allowances, or published prices. They are never added to fees. */
  estimates: readonly Line[];
  later: LaterYears;
}

export interface LaterYears {
  /** The fees that come back every year, with the amount for one year and their totals. */
  yearly: readonly Line[];
  totals: readonly Amount[];
  /** The same, for what applies only in some cases. */
  optional: readonly Line[];
  /**
   * What is paid again when something happens, as the documents say. None of it is in the totals.
   * `optional` is for a fee that applies only in some cases to begin with.
   */
  again: readonly { line: Line; text: string; optional: boolean }[];
  /** The documents do not say whether these come back. */
  open: readonly Line[];
}

export function planOf(route: Route, fees: Fees, picked: Picked = {}): Plan {
  const options: Picked = { ...startOptions(route), ...picked };
  const applies = ({ when }: Permit | Payment) =>
    !when || when.some(({ choice, option }) => options[choice]?.includes(option));
  const permits = route.permits.filter(applies);

  const costs = routeCosts(route, fees, options);
  const isFee = ({ cost }: CostLine) => cost.basis === 'statutory';
  const law = costs.included.filter(isFee).map(fromCost);
  const optional = costs.optional.map(fromCost);
  const others = costs.included.filter((line) => !isFee(line));
  const main = permits.filter((permit) => permit.main);
  const paid = [
    ...law.map((line) => ({ ...line, optional: false })),
    ...optional.filter(({ fee }) => fee).map((line) => ({ ...line, optional: true })),
  ];
  const permitFees = new Map(permits.map((permit) => [permit.id, feesOf(permit, fees)]));
  const belongsTo = (line: Line, permit: Permit) =>
    line.step
      ? line.step === permit.id
      : (permitFees.get(permit.id) ?? []).some((fee) => isFor(line, fee));

  return {
    steps: permits.map((permit) => ({
      permit,
      lines: paid.filter((line) => belongsTo(line, permit)),
    })),
    unplaced: paid.filter((line) => !permits.some((permit) => belongsTo(line, permit))),
    main,
    authorities: grantorsOf(main),
    law,
    lawTotals: addUp(law),
    optional,
    unconfirmed: (route.unconfirmed ?? []).filter(applies),
    quotes: others.filter(({ amount }) => !amount).map(fromCost),
    estimates: others.filter(({ amount }) => amount).map(fromCost),
    later: laterYears(law, optional, fees),
  };
}

/** Who grants these permits, each once. "NMDPRA and SON" are two. */
export const grantorsOf = (permits: readonly Permit[]): string[] => [
  ...new Set(
    permits.flatMap(({ authority }) =>
      /^[A-Z]+ and [A-Z]+$/.test(authority) ? authority.split(' and ') : authority,
    ),
  ),
];

const isFor = ({ fee }: Line, name: FeeName) => fee !== undefined && sameFee(fee, name);

function fromCost({ cost, amount }: CostLine): Line {
  const { id, label, note, fee, source, step } = cost;
  return {
    id,
    label,
    ...(note ? { note } : {}),
    ...(amount ? { amount } : {}),
    ...(fee ? { fee } : {}),
    ...(source ? { source } : {}),
    ...(step ? { step } : {}),
  };
}

/** The rows that a step names, and the processing or service charge that is paid with each. */
const feesOf = ({ fee, fees: own = fee ? [fee] : [] }: Permit, fees: Fees): FeeName[] =>
  own.flatMap((name) => [name, partnerOf(name, fees) ?? []].flat());

// ---------- Later years ----------

function laterYears(law: readonly Line[], optional: readonly Line[], fees: Fees): LaterYears {
  const rowOf = ({ fee }: Line) => fee && findFee(fees, fee);
  const yearly = law.flatMap((line) => yearlyLine(line, fees) ?? []);
  const isOther = (line: Line) => !rowOf(line)?.everyYear && line.amount?.high !== 0;
  const others = law.filter(isOther);
  const againOf = (lines: readonly Line[], isOptional: boolean) =>
    lines.flatMap((line) => {
      const text = rowOf(line)?.again;
      return text ? { line, text, optional: isOptional } : [];
    });
  return {
    yearly,
    totals: addUp(yearly),
    optional: optional.flatMap((line) => yearlyLine(line, fees) ?? []),
    again: [...againOf(others, false), ...againOf(optional.filter(isOther), true)],
    open: others.filter((line) => !rowOf(line)?.again),
  };
}

/**
 * The size that a sum is worked out for, from the names of its costs: "share capital up to
 * ₦1,000,000", "two storage tanks", "60,000 litres in all".
 */
export const assumptionsOf = (lines: readonly Pick<Line, 'label'>[]): string[] => [
  ...new Set(
    lines.flatMap(
      ({ label }) =>
        /(?:\b(?:with|for|of) (?=share capital up to |(?:one|two) (?!years?\b))|\bexample of )(.+)$/.exec(
          label,
        )?.[1] ?? [],
    ),
  ),
];

/** What a line costs in each later year, or nothing when no document says that it comes back. */
function yearlyLine(line: Line, fees: Fees): Line | undefined {
  const row = line.fee && findFee(fees, line.fee);
  if (!line.fee || !row?.everyYear) return undefined;
  if (row.everyYear !== 'same-fee') return laterLine(line, row.everyYear, fees);
  // Two years of a licence can be paid at once. The schedule prints the fee for one of them.
  if (!/^(year|annum)$/.test(row.per ?? '') || (line.fee.quantity ?? 1) === 1) return line;
  const { table, row: id } = line.fee;
  const amount = amountOf({ table, row: id }, fees);
  const paid = line.fee.quantity ?? 1;
  const note = [
    `The amount here is for one year. The first payment covers ${paid} years, so this begins in year ${paid + 1}.`,
    line.note && `When you first pay: ${line.note}`,
  ];
  return { ...line, ...(amount ? { amount } : {}), note: note.filter(Boolean).join(' ') };
}

/** The fee that each later year has in the place of the first one, such as that for a renewal. */
function laterLine(line: Line, { table, row: id }: FeeName, fees: Fees): Line | undefined {
  const row = findFee(fees, { table, row: id });
  if (!row) return undefined;
  const fee = {
    table,
    row: id,
    // A rate is paid as many times as the first one: for the same number of litres.
    ...(row.per && line.fee?.quantity ? { quantity: line.fee.quantity } : {}),
  };
  const amount = amountOf(fee, fees);
  return {
    id: line.id,
    label: row.item,
    ...(row.note ? { note: row.note } : {}),
    ...(amount ? { amount } : {}),
    fee,
  };
}

const amountOf = (fee: Fee, fees: Fees) =>
  costAmount({ id: 'fee', label: 'fee', basis: 'statutory', fee }, fees);
