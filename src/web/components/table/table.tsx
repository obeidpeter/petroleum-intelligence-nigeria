import type { ComponentChildren } from 'preact';
import { NotStated } from '../facts/facts.tsx';

export interface Column<Row> {
  /** Also names the value when a phone shows each row as a block. */
  head: string;
  /** What the head shows in place of its words, such as the years above a strip of months. */
  headAs?: ComponentChildren;
  /** What the cell shows. Null or undefined when nothing is on record. */
  cell: (row: Row) => ComponentChildren;
  /** A smaller second line, such as the publisher below a title. */
  below?: (row: Row) => ComponentChildren;
  /** For names that are titles or sentences: they get the weight of other text. */
  plain?: boolean;
  /** Keeps the words of each cell on one line, where there is room for the columns. */
  oneLine?: boolean;
  /** Numbers stand on the right, so that their digits line up. */
  number?: boolean;
  /** Small text, for a source or a status. */
  small?: boolean;
  /** In a "brief" table on a phone: shows the head before a value that does not say what it is. */
  named?: boolean;
  /** What stands in a cell without a value. "Not stated" when left out. */
  absent?: ComponentChildren;
}

/** Rows that belong together, such as the facilities of one kind. */
export interface RowGroup<Row> {
  /** Different for every element of the page. A link can lead to it. */
  id: string;
  /** Stands above the rows, over all columns. */
  title: ComponentChildren;
  rows: readonly Row[];
}

type Props<Row> = Look<Row> &
  (
    | { rows: readonly Row[]; groups?: undefined }
    /** In place of the rows, for a table in parts. The columns stay in line through all of them. */
    | { rows?: undefined; groups: readonly RowGroup<Row>[] }
  );

interface Look<Row> {
  /** What the table holds. It is always there for screen readers. */
  caption: string;
  showCaption?: boolean;
  /** The first one names the row. */
  columns: readonly [Column<Row>, ...Column<Row>[]];
  /** A text that no other row has. */
  rowId: (row: Row) => string;
  /**
   * What a phone does with it. "scroll" keeps the columns and lets the reader push them sideways:
   * for numbers that are compared. "stack" makes a block of each row, with the name of each value
   * beside it. "brief" does the same without names and without absent values, for a long register.
   */
  phones?: 'scroll' | 'stack' | 'brief';
  /** Less room between the rows, for many numbers. */
  tight?: boolean;
  /** The row that is chosen now, by its id. */
  chosen?: string;
  /** A last row with the sum of the others. */
  sum?: Row;
}

/** Every table of the site, except the key figures of the start page. */
export function Table<Row>({
  caption,
  showCaption,
  columns,
  rows = [],
  groups,
  rowId,
  phones = 'scroll',
  tight,
  chosen,
  sum,
}: Props<Row>) {
  const stacks = phones !== 'scroll';
  // A block has no role of a table row, so the roles are written out where rows can become blocks.
  const role = (name: 'table' | 'rowgroup' | 'row' | 'columnheader' | 'rowheader' | 'cell') =>
    stacks ? name : undefined;
  const classes = [
    'table',
    stacks && 'table-stack',
    phones === 'brief' && 'table-brief',
    tight && 'table-tight',
  ];

  const toCell = (row: Row, column: Column<Row>, isName: boolean) => {
    const { head, cell, below, plain, oneLine, number, small, named, absent } = column;
    const value = cell(row);
    const isAbsent = value === null || value === undefined;
    const look = [
      number && 'num',
      small && 'table-small',
      plain && 'table-plain',
      oneLine && 'table-one-line',
      named && 'table-named',
      isAbsent && 'table-absent',
    ];
    const content = isAbsent ? <NotStated>{absent}</NotStated> : value;
    const second = below?.(row);
    return isName ? (
      <th
        scope="row"
        role={role('rowheader')}
        class={join([...look, Boolean(second) && 'table-over'])}
        key={head}
      >
        {content}
        {second && <small class="table-below">{second}</small>}
      </th>
    ) : (
      <td role={role('cell')} class={join(look)} data-label={stacks ? head : undefined} key={head}>
        {stacks ? <span>{content}</span> : content}
        {second && <small class="table-below">{second}</small>}
      </td>
    );
  };
  const toRow = (row: Row, isSum = false) => {
    const id = isSum ? 'sum' : rowId(row);
    return (
      <tr
        role={role('row')}
        class={isSum ? 'table-sum' : undefined}
        aria-current={!isSum && id === chosen ? 'true' : undefined}
        key={id}
      >
        {columns.map((column, index) => toCell(row, column, index === 0))}
      </tr>
    );
  };

  const table = (
    <table class={join(classes)} role={role('table')}>
      <caption class={showCaption ? undefined : 'sr'}>{caption}</caption>
      <thead role={role('rowgroup')}>
        <tr role={role('row')}>
          {columns.map(({ head, headAs, number }) => (
            <th scope="col" role={role('columnheader')} class={join([number && 'num'])} key={head}>
              {headAs ? <span class="sr">{head}</span> : head}
              {headAs}
            </th>
          ))}
        </tr>
      </thead>
      {groups?.map(({ id, title, rows: own }) => (
        <tbody role={role('rowgroup')} class="table-part" id={id} key={id}>
          <tr role={role('row')} class="table-group">
            <th scope="rowgroup" role={role('rowheader')} colspan={columns.length}>
              {title}
            </th>
          </tr>
          {own.map((row) => toRow(row))}
        </tbody>
      ))}
      {(!groups || sum !== undefined) && (
        <tbody role={role('rowgroup')}>
          {rows.map((row) => toRow(row))}
          {sum !== undefined && toRow(sum, true)}
        </tbody>
      )}
    </table>
  );
  if (stacks) return table;
  return (
    // It takes the focus, so that a keyboard can push it sideways.
    <div class="table-scroll" tabindex={0} role="region" aria-label={caption}>
      {table}
    </div>
  );
}

const join = (classes: readonly (string | false | undefined)[]) =>
  classes.filter(Boolean).join(' ') || undefined;
