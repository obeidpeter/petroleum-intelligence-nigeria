import type { GalleryEntry } from '../../gallery/entry.ts';
import { factsheet, nuprcOil } from '../../gallery/examples.ts';
import { CitedText } from './cited-text.tsx';

export default {
  title: 'Text with sources',
  about:
    'For a guide and for the page about the site. The sources stand beside the paragraph that they support, and below it where there is less room.',
  examples: [
    {
      name: 'With two sources, with a link in the text, and without a source',
      content: (
        <CitedText
          paragraphs={[
            {
              text: 'No reuse terms were found for the reports of the two petroleum regulators. This site therefore shows national totals, averages and shares from their reports.',
              sources: [
                { ...factsheet, locator: 'Page 2' },
                { ...nuprcOil, locator: 'Table 1' },
              ],
            },
            {
              text: [
                'A term leads to the ',
                { text: 'glossary', to: 'glossary' },
                ' where it stands first.',
              ],
              sources: [{ ...factsheet, locator: 'Page 3' }],
            },
            {
              text: 'These checks find copying errors. They cannot show that a publisher measured correctly.',
              sources: [],
            },
          ]}
        />
      ),
    },
  ],
} satisfies GalleryEntry;
