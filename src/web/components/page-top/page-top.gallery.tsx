import type { GalleryEntry } from '../../gallery/gallery.tsx';
import { NextSteps } from '../link-list/link-list.tsx';
import { SearchForm } from '../search-form/search-form.tsx';
import { PageTop } from './page-top.tsx';

export default {
  title: 'Top of a page',
  about:
    'The title states the finding or names the thing. The first paragraph has three lines at most.',
  examples: [
    {
      name: 'With a place, a first paragraph and a margin',
      content: (
        <PageTop
          place={{
            above: [
              { label: 'Nigeria', to: 'map' },
              { label: 'Lagos', to: 'states/lagos' },
            ],
            here: 'Dangote Petroleum Refinery',
          }}
          title="Dangote Petroleum Refinery"
          lede="A crude oil refinery in the Lekki Free Zone, on the coast east of Lagos."
          side={{ label: 'About this record', content: <p>Checked on 23 December 2026.</p> }}
        />
      ),
    },
    {
      name: 'The start page',
      content: (
        <PageTop
          large
          title="Nigeria produced about 1.72 million barrels of oil and condensate a day in November 2026"
          side={{
            label: 'Where to start',
            content: (
              <NextSteps
                steps={[
                  {
                    to: 'explore',
                    label: 'Check, compare or cite a figure',
                    note: 'Oil, gas, rigs and fuel supply, month by month',
                  },
                  {
                    to: 'business',
                    label: 'Start or run a petroleum business',
                    note: 'Permits, who grants them and what the law charges',
                  },
                ]}
              />
            ),
          }}
        >
          <SearchForm id="top-search" />
        </PageTop>
      ),
    },
  ],
} satisfies GalleryEntry;
