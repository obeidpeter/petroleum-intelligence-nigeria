import type { ComponentChildren } from 'preact';
import type { Amount as Money } from '../../../shared/costs.ts';
import { Amount, type NoAmount } from '../amount/amount.tsx';

export interface CostRow {
  id: string;
  /** What is paid for. */
  label: ComponentChildren;
  /** What to know about it: when it applies, or what it leaves out. */
  note?: ComponentChildren;
  /** An amount, the reason why there is none, or a field for the reader's own. */
  amount: Money | NoAmount | { field: ComponentChildren };
  /** Said below an amount that is no sum: "for each litre". */
  per?: string | undefined;
  /** Where the amount is from, or whom to ask. */
  source?: ComponentChildren;
}

export interface CostSum {
  label: string;
  /** One for each currency, from addUp(). Naira and dollars are never added together. */
  totals: readonly Money[];
  /** What the sum leaves out, or what it rests on. It is always there, because a reader trusts a sum. */
  says: ComponentChildren;
}

export interface CostGroup {
  id: string;
  /** Left out when the heading above the table says it. */
  title?: ComponentChildren;
  rows: readonly CostRow[];
  sum?: CostSum;
}

interface Props {
  /** What the table adds up, for screen readers. */
  caption: string;
  /** The heads of the three columns. */
  heads?: readonly [cost: string, amount: string, source: string];
  groups: readonly CostGroup[];
  /** Links can lead to a row. The id of each one is then its id on the page, so no other part has it. */
  linked?: boolean;
}

const isMoney = (amount: object | string): amount is Money =>
  typeof amount === 'object' && 'currency' in amount;

/**
 * Costs that are added up, in groups that are never mixed: what the law sets, what applies only in
 * some cases, what a supplier has to quote. A group without a sum is not added to anything.
 */
export const CostTable = ({
  caption,
  heads = ['Cost', 'Amount', 'Where it comes from'],
  groups,
  linked = false,
}: Props) => {
  const hasNotes = groups.some(({ rows }) => rows.some(({ note }) => note));
  // The rows are grids, so that a note stands below its cost and is no part of the name of the row.
  // A grid has no role of a table row, so the roles are written out.
  return (
    <table class="cost-table" role="table">
      <caption class="sr">{caption}</caption>
      <thead role="rowgroup">
        <tr role="row">
          {heads.map((head, index) => (
            <th scope="col" role="columnheader" class={index === 1 ? 'num' : undefined} key={head}>
              {head}
            </th>
          ))}
          {hasNotes && (
            <th scope="col" role="columnheader" class="cost-table-note">
              Note
            </th>
          )}
        </tr>
      </thead>
      {groups.map(({ id, title, rows, sum }) => (
        <tbody role="rowgroup" key={id}>
          {title && (
            <tr role="row" class="cost-table-group">
              <th scope="rowgroup" role="rowheader" colspan={hasNotes ? 4 : 3}>
                {title}
              </th>
            </tr>
          )}
          {rows.map((row) => (
            <tr role="row" id={linked ? row.id : undefined} key={row.id}>
              <th scope="row" role="rowheader">
                <span class="cost-table-label">{row.label}</span>
              </th>
              <td role="cell" class="num">
                <Value {...row} />
              </td>
              <td role="cell" class="cost-table-source">
                {row.source}
              </td>
              {row.note && (
                <td role="cell" class="cost-table-note">
                  {row.note}
                </td>
              )}
            </tr>
          ))}
          {sum && (
            <tr role="row" class="cost-table-sum">
              <th scope="row" role="rowheader">
                <span class="cost-table-label">{sum.label}</span>
              </th>
              <td role="cell" class="num">
                <Totals totals={sum.totals} />
              </td>
              <td role="cell" class="cost-table-says">
                {sum.says}
              </td>
            </tr>
          )}
        </tbody>
      ))}
    </table>
  );
};

const Value = ({ amount, per }: CostRow) => {
  if (typeof amount === 'object' && !isMoney(amount)) return <>{amount.field}</>;
  return (
    <>
      <Amount amount={amount} />
      {per && <small>{per}</small>}
    </>
  );
};

/** One line for each currency. */
const Totals = ({ totals }: Pick<CostSum, 'totals'>) =>
  totals.length ? (
    <>
      {totals.map((total, index) => (
        <span class="cost-table-total" key={total.currency}>
          {index > 0 && 'and '}
          <Amount amount={total} />
        </span>
      ))}
    </>
  ) : (
    <span class="amount">No amount yet</span>
  );
