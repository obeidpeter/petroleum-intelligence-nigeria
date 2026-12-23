import type { GalleryEntry } from '../../gallery/gallery.tsx';
import { nuprcGas } from '../../gallery/examples.ts';
import { SourceLink } from '../source/source.tsx';
import { TwoFiguresCell, TwoFiguresNotice } from './two-figures.tsx';

export default {
  title: 'Two official figures',
  about: 'Both are shown together, with the source of each and the one that the site follows.',
  examples: [
    {
      name: 'In a cell',
      content: (
        <p>
          <TwoFiguresCell other="7.9% in the annual report">7.5%</TwoFiguresCell>
        </p>
      ),
    },
    {
      name: 'The notice',
      content: (
        <TwoFiguresNotice
          of="gas flared in 2025"
          figures={[
            {
              value: '203,964.64 MMSCF',
              source: <SourceLink {...nuprcGas} locator="January to December 2025" />,
            },
            {
              value: '216,257.7 MMSCF',
              source: (
                <SourceLink
                  name="NUPRC, annual report 2025"
                  url="https://www.nuprc.gov.ng/upload/nuprc_reports/NUPRC_2025_Annual_Report__PDF__7a90cf5925a08f35d4a1b930.pdf"
                  locator="Page 34, Table 23"
                />
              ),
            },
          ]}
        >
          The annual report does not say which is final. The site adds up the monthly files, because
          they name the months that can still change.
        </TwoFiguresNotice>
      ),
    },
  ],
} satisfies GalleryEntry;
