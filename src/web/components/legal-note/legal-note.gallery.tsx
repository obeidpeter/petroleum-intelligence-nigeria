import type { GalleryEntry } from '../../gallery/entry.ts';
import { LegalNote } from './legal-note.tsx';

export default {
  title: 'Not legal advice',
  about:
    'In the margin at the top of every page that explains the law: the guide, the calendar, a business route.',
  examples: [
    {
      name: 'With two authorities, and with none',
      content: (
        <div class="gallery-narrow side">
          <LegalNote
            law="The Act and the gazette are the law."
            decides={[
              { label: 'NUPRC', to: 'glossary/nuprc' },
              { label: 'NMDPRA', to: 'glossary/nmdpra' },
            ]}
            reviewedOn="2026-12-23"
          />
          <LegalNote
            law="Each date names the document that sets it."
            decides={[]}
            reviewedOn="2026-12-23"
          />
        </div>
      ),
    },
  ],
} satisfies GalleryEntry;
