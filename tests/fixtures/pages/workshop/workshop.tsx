import { Downloads } from '../../../../src/web/components/downloads/downloads.tsx';
import { LiveForm } from '../../../../src/web/components/live-form/live-form.tsx';
import { AddressNotice } from '../../../../src/web/components/notice/notice.tsx';
import type { QueryNotice } from '../../../../src/web/lib/query.ts';
import { FindBox } from '../../../../src/web/shell/find-box.tsx';
import { Island } from '../island.tsx';

export interface WorkshopProps {
  today: string;
  q: string;
  group: string;
  notices: readonly QueryNotice[];
  found: { name: string; group: string }[];
  total: number;
  /** The bytes of a published file. */
  catalogueSize: number;
  /** What a form sent with POST. */
  note: string | undefined;
}

export const WorkshopPage = ({
  today,
  q,
  group,
  notices,
  found,
  total,
  catalogueSize,
  note,
}: WorkshopProps) => (
  <>
    <h1>Workshop on {today}</h1>
    <AddressNotice notices={notices} />
    {note !== undefined && <p id="note">You wrote: {note}</p>}

    <LiveForm
      results="tools"
      action="/workshop"
      label="Filter the tools"
      count={`${found.length} of ${total} tools`}
      chosen={[q, group]}
    >
      <label for="tool-words">Words</label>
      <input id="tool-words" name="q" type="search" value={q} />
      <label for="tool-group">Group</label>
      <select id="tool-group" name="group">
        <option value="">All groups</option>
        <option value="hand" selected={group === 'hand'}>
          Hand tools
        </option>
        <option value="machine" selected={group === 'machine'}>
          Machines
        </option>
      </select>
    </LiveForm>
    <div id="tools">
      <ul>
        {found.map(({ name }) => (
          <li key={name}>{name}</li>
        ))}
      </ul>
      <Island of="workshop/counter" when="now" props={{ label: 'Results', start: found.length }} />
    </div>

    <h2>Islands</h2>
    <section id="now" aria-label="Now">
      <Island of="workshop/counter" when="now" props={{ label: 'Now', start: 3 }} />
    </section>

    <h2>A form that is sent</h2>
    <form method="post" action="/workshop">
      <label for="note-field">Note</label>
      <input id="note-field" name="note" />
      <button type="submit">Send</button>
    </form>

    <h2>A file</h2>
    <Downloads
      files={[
        { name: 'Catalogue', format: 'JSON', href: '/data/v1/index.json', bytes: catalogueSize },
      ]}
    />

    <h2>Finding</h2>
    {/* The header has it as soon as there is a search page. */}
    <FindBox id="workshop-find" />

    <h2>Copying</h2>
    <p id="citation">Words to copy.</p>
    <p>
      <button type="button" data-copy="#citation" data-needs-script>
        Copy the words
      </button>
      <button type="button" data-copy="address" data-say="Address copied." data-needs-script>
        Copy the address
      </button>
      <span role="status" />
    </p>

    {/* High enough that what follows is not near the screen. */}
    <svg width="10" height="3000" aria-hidden="true" />
    <h2>Far down</h2>
    <section id="far" aria-label="Far">
      <Island of="workshop/counter" when="visible" props={{ label: 'Far', start: 5 }} />
    </section>
  </>
);
