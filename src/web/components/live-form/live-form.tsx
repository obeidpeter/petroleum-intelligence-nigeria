import type { ComponentChildren } from 'preact';
import { Button } from '../button/button.tsx';
import { ProblemLine } from '../message/message.tsx';

/**
 * What the form is for. "filters" leave a part of a list, and "choices" are what a page works out
 * its text and its sums for.
 */
type Purpose = 'filters' | 'choices';

/** What the form says, and what its script says while an answer is on its way. */
const texts = {
  filters: {
    button: 'Show the results',
    waiting: 'Updating the list…',
    problem: 'The list could not be updated, so it does not fit the filters yet.',
    chosen: 'Only',
    clear: 'Clear the filters',
  },
  choices: {
    button: 'Show the page for this choice',
    waiting: 'Updating the page…',
    problem: 'The page could not be updated, so it does not fit your choice yet.',
    chosen: 'Chosen',
    clear: 'Go back to the first choice',
  },
} satisfies Record<Purpose, object>;

interface Props {
  purpose?: Purpose;
  /** The id of the element that holds the results. It stands outside of the form. */
  results: string;
  /**
   * The address of the page with the list, from linkAddress(). It answers the form. A form far below
   * the top names its part of the page, linkAddress('licensing', {}, 'blocks'). Without scripts the
   * reader comes back to it, and so does everybody who gets the address.
   */
  action: string;
  /** What the form is for: "Filter the glossary". Screen readers say it. */
  label: string;
  /**
   * How many results there are now: "12 of 169 terms". For choices, the most important result. It is
   * read out after each change.
   */
  count: string;
  /**
   * What is chosen, in words: [q && quote(q), category && categories[category]]. It is printed with
   * the results, and a link leads back to the start. What is empty is left out.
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
 * The filters of a list, or the choices that a page is worked out for. Without scripts this is an
 * ordinary form with a button: the worker reads the address and writes the page for it. With
 * scripts, src/web/client/parts/live-forms.ts asks for the same address while the reader types and
 * puts the new results in place, so a page needs no code of its own for this.
 */
export const LiveForm = ({
  purpose = 'filters',
  results,
  action,
  label,
  count,
  chosen,
  keep = {},
  children,
}: Props) => (
  <form
    class={purpose === 'choices' ? 'live-form live-form-choices' : 'live-form'}
    method="get"
    action={action}
    aria-label={label}
    data-live-form={results}
    data-live-waiting={texts[purpose].waiting}
    autocomplete="off"
  >
    {Object.entries(keep).map(([name, value]) => (
      <input type="hidden" name={name} value={value} data-live-kept key={name} />
    ))}
    <div class="live-form-fields">{children}</div>
    <div class="live-form-foot">
      <Button type="submit" data-without-script>
        {texts[purpose].button}
      </Button>
      {/* The page of a choice begins with its result, so there it is only read out. */}
      <p role="status" class={purpose === 'choices' ? 'sr' : undefined} data-live-part="count">
        {count}
      </p>
      <span data-live-part="clear">
        <Chosen words={chosen.flatMap((words) => words || [])} action={action} purpose={purpose} />
      </span>
    </div>
    <div class="live-form-problem" role="alert" data-live-problem hidden>
      <ProblemLine>{texts[purpose].problem}</ProblemLine>
      <Button type="submit" data-live-retry>
        Try again
      </Button>
    </div>
  </form>
);

interface ChosenProps {
  words: readonly string[];
  action: string;
  purpose: Purpose;
}

const Chosen = ({ words, action, purpose }: ChosenProps) =>
  words.length ? (
    <>
      <span class="print-only">
        {texts[purpose].chosen}: {words.join(', ')}.
      </span>
      {/* eslint-disable-next-line no-restricted-syntax -- the address is from linkAddress() */}
      <a href={action}>{texts[purpose].clear}</a>
    </>
  ) : null;
