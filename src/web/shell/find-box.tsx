import { linkAddress } from '../../shared/links.ts';
import { searchLabel } from '../components/search-form/search-form.tsx';

/**
 * The search in the header. It is a form that leads to the search page.
 * src/web/client/parts/find-box.ts adds the names that fit while the reader types.
 */
export const FindBox = ({ id }: { id: string }) => (
  <form
    class="header-find"
    role="search"
    aria-label="Find from any page"
    action={linkAddress('search')}
    data-find
  >
    <label class="sr" for={id}>
      {searchLabel}
    </label>
    <input
      class="field-input"
      id={id}
      name="q"
      type="search"
      placeholder="Figure, place or permit"
      autocomplete="off"
    />
  </form>
);
