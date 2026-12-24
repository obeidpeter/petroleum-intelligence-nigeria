import type { ComponentChildren } from 'preact';
import { linkAddress } from '../../../shared/links.ts';
import { Button, TextButton } from '../button/button.tsx';
import { TextField } from '../field/field.tsx';

/**
 * A field for a question on another page. It leads to the page with the answer and needs no script.
 * The question travels in the body of the request, so that it is in no address and in no log.
 */
export const AskForm = ({ id }: { id: string }) => (
  <form class="ask-form" method="post" action={linkAddress('ask')} aria-label="Ask a question">
    <TextField id={id} name="q" label="Your question" hideLabel placeholder="Type your question" />
    <Button type="submit">Ask</Button>
  </form>
);

interface AskThisProps {
  /** What the reader has typed on this page. */
  question: string;
  /** Before the button: why this is worth a press. */
  children: ComponentChildren;
  /** Says what the button does: "Ask it". */
  label: string;
  /** For the margin, where the button stands in the sentence. */
  inText?: boolean;
}

/** Hands on the words of the reader as a question. */
export const AskThis = ({ question, children, label, inText }: AskThisProps) => (
  <form
    class={inText ? 'ask-form-line' : 'ask-form-offer'}
    method="post"
    action={linkAddress('ask')}
  >
    <p>{children}</p>
    {inText ? (
      <TextButton type="submit" name="q" value={question}>
        {label}
      </TextButton>
    ) : (
      <Button type="submit" name="q" value={question}>
        {label}
      </Button>
    )}
  </form>
);
