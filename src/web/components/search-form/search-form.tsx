import { linkAddress } from '../../../shared/links.ts';
import { Button } from '../button/button.tsx';

export const searchLabel = 'Find a figure, place, permit or term';

/** A search in the middle of a page. It leads to the search page and needs no script. */
export const SearchForm = ({ id, value }: { id: string; value?: string }) => (
  <form
    class="search-form"
    role="search"
    aria-label="Search this site"
    action={linkAddress('search')}
  >
    <label class="sr" for={id}>
      {searchLabel}
    </label>
    <input
      class="field-input"
      id={id}
      name="q"
      type="search"
      value={value}
      placeholder="Figure, place, permit or term"
      autocomplete="off"
    />
    <Button type="submit" main>
      Search
    </Button>
  </form>
);
