import type { GalleryEntry } from '../../gallery/gallery.tsx';
import { Button, ButtonRow, CopyButton, LinkButton, TextButton } from './button.tsx';

export default {
  title: 'Buttons',
  about:
    'One main action in a view at most. A button that needs a script is not shown without one.',
  examples: [
    {
      name: 'Buttons',
      content: (
        <ButtonRow>
          <Button main>Show the chart</Button>
          <Button>Start the axis at zero</Button>
          <Button pressed>Pressed</Button>
          <Button pressed={false}>Not pressed</Button>
          <Button disabled>Not available</Button>
          <Button main disabled>
            Not available
          </Button>
          <TextButton>Clear the filters</TextButton>
        </ButtonRow>
      ),
    },
    {
      name: 'Links that look like buttons',
      content: (
        <ButtonRow>
          <LinkButton to="explore" query={{ s: 'combined,crude' }}>
            Open in the explorer
          </LinkButton>
          <LinkButton main to="ask">
            Ask a question
          </LinkButton>
          <LinkButton href="https://www.nmdpra.gov.ng/">Apply at NMDPRA</LinkButton>
          <LinkButton file="/data/v1/series/combined.csv">Download CSV</LinkButton>
        </ButtonRow>
      ),
    },
    {
      name: 'Copy',
      content: <CopyButton from="address">Copy the link</CopyButton>,
    },
  ],
} satisfies GalleryEntry;
