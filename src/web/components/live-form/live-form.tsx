import type { ComponentChildren } from 'preact';

interface Props {
  /** The id of the element that holds the results. It stands outside of the form. */
  results: string;
  /** The address of the page with the list, from linkAddress(). It answers the form. */
  action: string;
  /** What the form is for: "Filter the glossary". Screen readers say it. */
  label: string;
  /** How many results there are now: "12 of 169 terms". It is read out after each change. */
  count: string;
  /** True when a filter is set. Then a link leads back to the whole list. */
  filtered: boolean;
  /** The fields. Each has a name from the parameters of the page, and a label. */
  children: ComponentChildren;
}

/**
 * The filters of a list. Without scripts this is an ordinary form with a button: the worker reads
 * the address and writes the filtered list. With scripts, src/web/client/parts/live-forms.ts asks
 * for the same address while the reader types and puts the new results in place, so a page needs no
 * filter code of its own.
 *
 * The value of a field for "everything" is the empty text, and is left out of the address.
 */
export function LiveForm({ results, action, label, count, filtered, children }: Props) {
  return (
    <form
      class="live-form"
      method="get"
      action={action}
      aria-label={label}
      data-live-form={results}
      autocomplete="off"
    >
      <div class="live-form-fields">{children}</div>
      <div class="live-form-foot">
        <p class="live-form-count" role="status" data-live-part="count">
          {count}
        </p>
        <button type="submit" class="button" data-without-script>
          Show the results
        </button>
        <span data-live-part="clear">
          {/* eslint-disable-next-line no-restricted-syntax -- the address is from linkAddress() */}
          {filtered && <a href={action}>Clear the filters</a>}
        </span>
      </div>
      <p class="live-form-problem" role="alert" data-live-problem hidden>
        The list could not be updated, so it does not fit the filters yet.{' '}
        <button type="submit" class="button" data-live-retry>
          Try again
        </button>
      </p>
    </form>
  );
}
