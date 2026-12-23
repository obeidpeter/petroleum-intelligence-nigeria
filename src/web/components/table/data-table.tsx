import type { ComponentChildren } from 'preact';
import './data-table.css';

/** A table that scrolls sideways on a narrow screen. The children are its rows. */
export function DataTable({
  columns,
  children,
}: {
  columns: readonly string[];
  children: ComponentChildren;
}) {
  return (
    <div class="table-scroll">
      <table class="data-table">
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column}>{column}</th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
