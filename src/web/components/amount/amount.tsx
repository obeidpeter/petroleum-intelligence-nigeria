import type { Amount as Money } from '../../../shared/costs.ts';
import { formatMoneyRange } from '../../../shared/format.ts';

/** Why there is no amount. The words differ, because the reader's next step does. */
export type NoAmount =
  /** A supplier names the price. */
  | 'quote'
  /** The documents that were read name no fee. That is not the same as "free". */
  | 'not-found'
  /** A state or local authority sets it. */
  | 'local'
  /** Each training centre has its own price. */
  | 'centre'
  /** The amount depends on something that the note explains. */
  | 'depends';

const words: Record<NoAmount, string> = {
  quote: 'To be quoted',
  'not-found': 'No fee found',
  local: 'Set locally',
  centre: 'Set by the training centre',
  depends: 'It depends',
};

/** One amount or range, in its own currency, or in words why there is none. */
export const Amount = ({ amount }: { amount: Money | NoAmount }) =>
  typeof amount === 'string' ? (
    <span class="amount">{words[amount]}</span>
  ) : (
    <span class="amount">{formatMoneyRange(amount)}</span>
  );

interface TotalProps {
  /** One for each currency, from addUp(). Naira and dollars are never added together. */
  totals: readonly Money[];
  /** How many costs have no amount yet and are not in the total. */
  withoutAmount: number;
}

/** A sum, which always says what it leaves out. */
export const AmountTotal = ({ totals, withoutAmount }: TotalProps) => (
  <span class="amount-total">
    {totals.length ? (
      totals.map((total, index) => (
        <span key={total.currency}>
          {index > 0 && <span class="amount-and">and </span>}
          <Amount amount={total} />
        </span>
      ))
    ) : (
      <span class="amount">No amount is known yet</span>
    )}
    {totals.length > 0 && withoutAmount > 0 && (
      <small>
        Not counted: {withoutAmount === 1 ? '1 cost' : `${withoutAmount} costs`} without an amount
      </small>
    )}
  </span>
);
