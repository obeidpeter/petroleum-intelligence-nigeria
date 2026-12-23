import type { GalleryEntry } from '../../gallery/gallery.tsx';
import { nuprcOil, nuprcRigs } from '../../gallery/examples.ts';
import { SourceLink } from '../source/source.tsx';
import { Figure } from './figure.tsx';

export default {
  title: 'A figure',
  about:
    'The value, its unit, its month, its status and its source stand together, wherever a figure is.',
  examples: [
    {
      name: 'With a figure',
      content: (
        <Figure
          name="Oil and condensate"
          value={1716.74}
          unit="kb/d"
          digits={2}
          period="2026-11"
          status="provisional"
          source={<SourceLink {...nuprcOil} locator="Page 1" />}
        />
      ),
    },
    {
      name: 'Printed without a figure',
      content: (
        <Figure
          name="Active rigs"
          value={null}
          unit="rigs"
          digits={0}
          period="2025-11"
          status="missing"
          source={<SourceLink {...nuprcRigs} />}
        />
      ),
    },
    {
      name: 'Not published yet',
      content: (
        <Figure
          value={null}
          unit="kb/d"
          digits={2}
          period="2026-12"
          status="not_yet_published"
          source={<SourceLink {...nuprcOil} />}
        />
      ),
    },
  ],
} satisfies GalleryEntry;
