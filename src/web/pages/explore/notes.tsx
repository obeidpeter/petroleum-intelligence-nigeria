import { formatPeriods } from '../../../shared/periods.ts';
import { Fold } from '../../components/fold/fold.tsx';
import { SiteLink } from '../../components/link/site-link.tsx';
import { Section } from '../../components/section/section.tsx';
import { Table } from '../../components/table/table.tsx';
import type { NotedMonth } from './view.ts';

/** So many stand open. The others are one press away, unless it is only one. */
const most = 5;

/** What the records say about the months shown: remarks, second figures and restated figures. */
export function Notes({ notes }: { notes: readonly NotedMonth[] }) {
  const open = notes.length === most + 1 ? notes.length : most;
  return (
    <Section
      id="notes"
      title="Notes on these months"
      side={
        <p>
          A note says what is known about a figure beside its status: that it was restated, that
          another document gives a different one, or why it moved.
        </p>
      }
    >
      <NotesTable notes={notes.slice(0, open)} />
      {notes.length > open && (
        <Fold summary={`The other ${notes.length - open} notes`}>
          <NotesTable notes={notes.slice(open)} />
        </Fold>
      )}
    </Section>
  );
}

const NotesTable = ({ notes }: { notes: readonly NotedMonth[] }) => (
  <Table
    caption="Notes on the months shown, the newest first"
    phones="brief"
    columns={[
      { head: 'Month', oneLine: true, cell: ({ periods }) => formatPeriods(periods) },
      { head: 'Measure', oneLine: true, cell: ({ measure }) => measure },
      {
        head: 'Note',
        cell: ({ text, table }) =>
          table ? (
            <>
              {text} Both sets: <SiteLink to={`catalogue/${table.id}`}>{table.title}</SiteLink>
            </>
          ) : (
            text
          ),
      },
    ]}
    rows={notes}
    rowId={({ measure, periods, text }) => `${measure} ${periods.join()} ${text.slice(0, 20)}`}
  />
);
