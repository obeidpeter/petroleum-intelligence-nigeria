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
type Fees = Site['fees'];
type FeeRow = Fees[number]['rows'][number];

/** One thing that is paid for. */
export interface Line {
  /** Different for every line of a route. */
  id: string;
  label: string;
  note?: string;
  /** Absent when no document gives it, or when it has to be quoted. */
  amount?: Amount;
  /** What the amount is for, when it is a rate and no sum: "litre". */
  per?: string;
  /** The rows of the fee tables behind it. A cost that no law sets has none. */
  fees: readonly FeeName[];
  /** The source of a price that somebody published. */
  source?: string;
  /** The step that explains it, when the step does not name the fee or no cost of the route holds it. */
  step?: string;
  /** True for a fee that only a step has. Its amount can be a range, because the step covers several. */
  isOfStep?: true;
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
  /** Licences that are renewed at a fee of another amount. */
  otherFee: readonly Line[];
  /** The documents do not say whether these come back. */
  open: readonly Line[];
}

export function planOf(route: Route, fees: Fees, picked: Picked = {}): Plan {
  const options: Picked = { ...startOptions(route), ...picked };
  const applies = ({ when }: Permit) =>
    !when || when.some(({ choice, option }) => options[choice]?.includes(option));
  const permits = route.permits.filter(applies);

  const costs = routeCosts(route, fees, options);
  const isFee = ({ cost }: CostLine) => cost.basis === 'statutory';
  // The older routes have no fees among their costs. Those of their steps are added up instead.
  const uncounted = permits.flatMap((permit) => {
    const line = lineOf(permit, route, fees);
    return line ? [{ line, optional: permit.optional === true }] : [];
  });
  const law = [
    ...costs.included.filter(isFee).map(fromCost),
    ...uncounted.flatMap(({ line, optional }) => (optional ? [] : line)),
  ];
  const optional = [
    ...costs.optional.map(fromCost),
    ...uncounted.flatMap(({ line, optional: isOptional }) => (isOptional ? line : [])),
  ];
  const others = costs.included.filter((line) => !isFee(line));
  const main = permits.filter((permit) => permit.main);
  const paid = [
    ...law.map((line) => ({ ...line, optional: false })),
    ...optional.filter((line) => line.fees.length).map((line) => ({ ...line, optional: true })),
  ];
  const belongsTo = (line: Line, permit: Permit) =>
    line.step ? line.step === permit.id : feesOf(permit, fees).some((fee) => hasFee(line, fee));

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

const hasFee = (line: Line, fee: FeeName) => line.fees.some((own) => sameFee(own, fee));

function fromCost({ cost, amount }: CostLine): Line {
  const { id, label, note, fee, source, step } = cost;
  return {
    id,
    label,
    ...(note ? { note } : {}),
    ...(amount ? { amount } : {}),
    fees: fee ? [{ table: fee.table, row: fee.row }] : [],
    ...(source ? { source } : {}),
    ...(step ? { step } : {}),
  };
}

const ownFees = ({ fee, fees = fee ? [fee] : [] }: Permit): readonly FeeName[] => fees;

/** The rows that a step names, and the processing or service charge that is paid with each. */
const feesOf = (permit: Permit, fees: Fees): FeeName[] =>
  ownFees(permit).flatMap((fee) => [fee, partnerOf(fee, fees) ?? []].flat());

/** A line for the fee of a step, unless the costs of the route hold it already. */
function lineOf(permit: Permit, { costs }: Route, fees: Fees): Line | undefined {
  const rows = ownFees(permit);
  const isCounted = (row: FeeName) => costs.some(({ fee }) => fee && sameFee(fee, row));
  if (!rows.length || rows.some(isCounted)) return undefined;
  const amount = rangeOf(rows, fees);
  const per = rows.length === 1 && rows[0] && findFee(fees, rows[0])?.per;
  return {
    id: `step-${permit.id}`,
    label: permit.title,
    ...(amount ? { amount } : {}),
    ...(per ? { per } : {}),
    fees: feesOf(permit, fees),
    step: permit.id,
    isOfStep: true,
  };
}

/** From the lowest to the highest of several fees, each with its charge. One of them applies. */
function rangeOf(rows: readonly FeeName[], fees: Fees): Amount | undefined {
  const amounts = rows.map((row) =>
    addUp([row, partnerOf(row, fees) ?? []].flat().map((fee) => withAmount(fee, fees))),
  );
  const [first] = amounts.flat();
  // A row without an amount, or in another currency, leaves nothing to compare.
  if (!first || amounts.some((sums) => sums.length !== 1 || sums[0]?.currency !== first.currency))
    return undefined;
  const all = amounts.flat();
  return {
    currency: first.currency,
    low: Math.min(...all.map(({ low }) => low)),
    high: Math.max(...all.map(({ high }) => high)),
  };
}

function withAmount(fee: FeeName, fees: Fees): { amount?: Amount } {
  const amount = costAmount({ id: 'fee', label: 'fee', basis: 'statutory', fee }, fees);
  return amount ? { amount } : {};
}

// ---------- Later years ----------

/** True for a fee that the schedule itself prints for one year. */
const isPerYear = ({ per }: FeeRow) => per === 'year' || per === 'annum';

function laterYears(law: readonly Line[], optional: readonly Line[], fees: Fees): LaterYears {
  const yearly = law.flatMap((line) => yearlyLine(line, fees) ?? []);
  const comes = (line: Line, how: FeeRow['everyYear']) =>
    line.fees.some((fee) => findFee(fees, fee)?.everyYear === how);
  return {
    yearly,
    totals: addUp(yearly),
    optional: optional.flatMap((line) => yearlyLine(line, fees) ?? []),
    otherFee: law.filter((line) => comes(line, 'other-fee')),
    open: law.filter(
      (line) =>
        !comes(line, 'same-fee') &&
        !comes(line, 'other-fee') &&
        (line.amount?.high ?? 1) > 0 &&
        !line.fees.every((fee) => isOnce(findFee(fees, fee))),
    ),
  };
}

/** A company is registered once, and so is its name. The schedule of the CAC calls them this. */
const isOnce = (row: FeeRow | undefined): boolean =>
  /^(name reservation|incorporation of company)\b/i.test(row?.item ?? '');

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
  const rows = line.fees.flatMap((fee) => findFee(fees, fee) ?? []);
  const returning = rows.filter(({ everyYear }) => everyYear === 'same-fee');
  if (!returning.length) return undefined;
  // Two years of a licence can be paid at once. The schedule prints the fee for one of them.
  const [row] = returning;
  if (row && rows.length === 1 && isPerYear(row) && row.amount !== null) {
    const amount = { currency: row.currency, low: row.amount, high: row.amount };
    if (line.amount?.low === amount.low) return line;
    const note = [
      'The amount here is for one year.',
      line.note && `When you first pay: ${line.note}`,
    ];
    return { ...line, amount, note: note.filter(Boolean).join(' ') };
  }
  if (returning.length === rows.length) return line;
  // Only some levels of a registration are renewed. The names of these say which.
  const renewed = line.fees.filter((fee) => findFee(fees, fee)?.everyYear === 'same-fee');
  const some = rangeOf(renewed, fees);
  const names = returning.map(({ item }) => item).join(', ');
  const later = {
    ...line,
    fees: renewed,
    note: [`Only this comes back: ${names}.`, line.note].filter(Boolean).join(' '),
  };
  if (some) later.amount = some;
  else delete later.amount;
  return later;
}
