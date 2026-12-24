import type { GalleryEntry } from '../../gallery/entry.ts';
import { linkTerms } from '../../lib/term-links.ts';
import { LinkedText } from './linked-text.tsx';

export default {
  title: 'Text with links to the glossary',
  about:
    'linkTerms() finds the terms of the glossary in the texts of a page. Each one is a link where it stands first, and plain text after that.',
  examples: [
    {
      name: 'A term that comes twice, an abbreviation, and a text without any',
      content: (site) =>
        linkTerms(site, [
          'NUPRC counts condensate and crude oil apart. Condensate is lighter than crude oil.',
          'NUPRC publishes both every month.',
        ]).map((parts, index) => (
          <p key={index}>
            <LinkedText parts={parts} />
          </p>
        )),
    },
  ],
} satisfies GalleryEntry;
