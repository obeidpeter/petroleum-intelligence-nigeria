import type { ComponentType } from 'preact';
import { Island as TypedIsland } from '../../../../src/web/components/island/island.tsx';
import { LiveForm } from '../../../../src/web/components/live-form/live-form.tsx';

export interface WorkshopProps {
  today: string;
  q: string;
  group: string;
  notices: string[];
  found: { name: string; group: string }[];
  total: number;
  /** What a form sent with POST. */
  note: string | undefined;
}

// The generated list, and so the type, has only the islands of the real pages.
const Island = TypedIsland as unknown as ComponentType<{
  of: string;
  props: object;
  when: 'now' | 'visible';
}>;

export const WorkshopPage = ({ today, q, group, notices, found, total, note }: WorkshopProps) => (
  <>
    <h1>Workshop on {today}</h1>
    {notices.map((notice) => (
      <p key={notice}>{notice}</p>
    ))}
    {note !== undefined && <p id="note">You wrote: {note}</p>}

    <LiveForm
      results="tools"
      action="/workshop"
      label="Filter the tools"
      count={`${found.length} of ${total} tools`}
      filtered={q !== '' || group !== ''}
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
    <section id="broken" aria-label="Broken">
      <Island of="workshop/broken" when="now" props={{ text: 'Written by the worker' }} />
    </section>
    <section id="fragile" aria-label="Fragile">
      <Island of="workshop/fragile" when="now" props={{ text: 'Still correct </script>' }} />
    </section>

    <h2>A form that is sent</h2>
    <form method="post" action="/workshop">
      <label for="note-field">Note</label>
      <input id="note-field" name="note" />
      <button type="submit">Send</button>
    </form>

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
