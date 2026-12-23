import type { ComponentChildren } from 'preact';
import { Button } from '../button/button.tsx';
import { ProblemLine } from '../message/message.tsx';

interface Props {
  /** The id of the element that holds the results. It stands outside of the form. */
  results: string;
  /** The address of the page with the list, from linkAddress(). It answers the form. */
  action: string;
  /** What the form is for: "Filter the glossary". Screen readers say it. */
  label: string;
  /** How many results there are now: "12 of 169 terms". It is read out after each change. */
  count: string;
  /**
   * What is chosen, in words: [q && quote(q), category && categories[category]]. It is printed with
   * the list, and a link leads back to the whole list. What is empty is left out.
   */
  chosen: readonly (string | false | undefined)[];
  /**
   * Values in the address that belong to another part of the page, such as a calculator. They stay
   * there when a filter changes.
   */
  keep?: Readonly<Record<string, string>>;
  /**
   * The fields, each in a FilterItem. They have names from the parameters of the page, and a field
   * for "everything" has the empty text as its value, which is left out of the address.
   */
  children: ComponentChildren;
}

/**
 * The filters of a list. Without scripts this is an ordinary form with a button: the worker reads
 * the address and writes the filtered list. With scripts, src/web/client/parts/live-forms.ts asks
 * for the same address while the reader types and puts the new results in place, so a page needs no
 * filter code of its own.
 */
export const LiveForm = ({ results, action, label, count, chosen, keep = {}, children }: Props) => (
  <form
    class="live-form"
    method="get"
    action={action}
    aria-label={label}
    data-live-form={results}
    autocomplete="off"
  >
    {Object.entries(keep).map(([name, value]) => (
      <input type="hidden" name={name} value={value} data-live-kept key={name} />
    ))}
    <div class="live-form-fields">{children}</div>
    <div class="live-form-foot">
      <Button type="submit" data-without-script>
        Show the results
      </Button>
      <p role="status" data-live-part="count">
        {count}
      </p>
      <span data-live-part="clear">
        <Chosen words={chosen.flatMap((words) => words || [])} action={action} />
      </span>
    </div>
    <div class="live-form-problem" role="alert" data-live-problem hidden>
      <ProblemLine>The list could not be updated, so it does not fit the filters yet.</ProblemLine>
      <Button type="submit" data-live-retry>
        Try again
      </Button>
    </div>
  </form>
);

const Chosen = ({ words, action }: { words: readonly string[]; action: string }) =>
  words.length ? (
    <>
      <span class="print-only">Only: {words.join(', ')}.</span>
      {/* eslint-disable-next-line no-restricted-syntax -- the address is from linkAddress() */}
      <a href={action}>Clear the filters</a>
    </>
  ) : null;
