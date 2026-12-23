import type { GalleryEntry } from '../../gallery/gallery.tsx';
import { factsheet, nuprcOil } from '../../gallery/examples.ts';
import { Citation } from '../citation/citation.tsx';
import { Downloads } from '../downloads/downloads.tsx';
import { formatCitation } from '../../../shared/citation.ts';
import { SourceList, Sources } from './source.tsx';

export default {
  title: 'Sources, citation and downloads',
  about:
    'A source has a name, a link and the place in the document. A link that no longer works says so.',
  examples: [
    {
      name: 'In one line',
      content: (
        <p class="note">
          <Sources
            sources={[
              { ...factsheet, locator: 'Page 2' },
              { ...nuprcOil, locator: 'Table 1' },
              { ...nuprcOil, name: 'NUPRC, old address', link: 'dead' },
              { ...nuprcOil, name: 'NUPRC, slow address', link: 'unreachable' },
            ]}
          />
        </p>
      ),
    },
    {
      name: 'As a list',
      content: (
        <SourceList
          sources={[
            {
              ...factsheet,
              publisher: 'Nigerian Midstream and Downstream Petroleum Regulatory Authority',
              locator: 'Page 2',
              supports: 'Days of petrol stock for November 2026.',
              dated: 'December 2026',
              readOn: '2026-12-23',
            },
            {
              ...nuprcOil,
              publisher: 'Nigerian Upstream Petroleum Regulatory Commission',
              link: 'dead',
              readOn: '2026-12-23',
            },
          ]}
        />
      ),
    },
    {
      name: 'A citation',
      content: (
        <Citation
          id="gallery-citation"
          text={formatCitation({
            publisher: 'Nigerian Upstream Petroleum Regulatory Commission (NUPRC)',
            title: 'national oil production report',
            statement: 'Oil and condensate, November 2026: 1,716.74 kb/d, provisional',
            url: nuprcOil.url,
            readOn: '2026-12-23',
          })}
        />
      ),
    },
    {
      name: 'Files',
      content: (
        <Downloads
          files={[
            {
              name: 'Oil and condensate, every month',
              format: 'CSV',
              href: '/data/v1/series/combined.csv',
              bytes: 4213,
            },
            {
              name: 'Every record on the map',
              format: 'GeoJSON',
              href: '/data/v1/assets.geojson',
              bytes: 1_310_000,
              note: 'Most positions are approximate. Each record says how exact its own is.',
            },
          ]}
        />
      ),
    },
  ],
} satisfies GalleryEntry;
