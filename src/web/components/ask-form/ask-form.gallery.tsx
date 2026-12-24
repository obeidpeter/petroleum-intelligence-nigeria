import type { GalleryEntry } from '../../gallery/entry.ts';
import { AskForm, AskThis } from './ask-form.tsx';

export default {
  title: 'Ask from another page',
  about:
    'Ways to the page /ask that take the words of the reader along. They are forms, so they work without scripts and the question is in no address.',
  examples: [
    { name: 'A field', content: <AskForm id="ask-form-example" /> },
    {
      name: 'For words that read like a question',
      content: (
        <AskThis question="Who regulates filling stations?" label="Ask it">
          This reads like a question.
        </AskThis>
      ),
    },
    {
      name: 'In the margin',
      content: (
        <AskThis question="filling stations" label="Ask it as a question" inText>
          Not what you meant?
        </AskThis>
      ),
    },
  ],
} satisfies GalleryEntry;
