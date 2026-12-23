import type { GalleryEntry } from '../../gallery/gallery.tsx';
import { factsheet, nuprcOil } from '../../gallery/examples.ts';
import { Sources } from '../source/source.tsx';
import { DatedList, type DatedItem } from './dated-list.tsx';

const guidelines = {
  name: '2026 licensing guidelines',
  url: 'https://br2026.nuprc.gov.ng/',
  locator: 'Schedule A, item 2.3',
};
const items: DatedItem[] = [
  {
    id: 'release',
    when: { date: '2027-01-11', endDate: '2027-01-13', lastSafeDay: '2027-01-13' },
    title: 'NUPRC may publish oil production for December',
    note: 'From the dates of its releases for June to October 2026.',
    certainty: 'expected',
    sources: <Sources sources={[nuprcOil]} />,
  },
  {
    id: 'registration',
    when: { date: '2027-01-15', lastSafeDay: '2027-01-15' },
    time: '4.30 pm',
    title: 'Registration closes for the 2026 licensing round',
    certainty: 'confirmed',
    sources: <Sources sources={[guidelines]} />,
    important: true,
  },
  {
    id: 'before',
    when: { date: '2027-01-31', lastSafeDay: '2027-01-30' },
    title: 'A date that has to be met before the day itself',
    certainty: 'confirmed',
    sources: <Sources sources={[guidelines]} />,
  },
  {
    id: 'open',
    when: { date: '2026-12-01', endDate: '2027-01-29', lastSafeDay: '2027-01-29' },
    title: 'An event that has begun',
    certainty: 'confirmed',
    sources: <Sources sources={[guidelines]} />,
  },
  {
    id: 'rule',
    when: 'Within 60 days after the end of the year',
    title: 'An event that has only a rule',
    certainty: 'confirmed',
    sources: <Sources sources={[guidelines]} />,
  },
];

export default {
  title: 'Dates and changes',
  about:
    'The full date, what happens, fixed or expected, and the source. An entry without a source is not listed.',
  examples: [
    { name: 'Next dates', content: <DatedList items={items} today="2026-12-23" /> },
    {
      name: 'What changed, in the margin',
      content: (
        <div class="gallery-narrow side">
          <DatedList
            items={[
              {
                id: 'oil-added',
                when: '2026-12-11',
                title: 'Oil production for November added',
                sources: <Sources sources={[nuprcOil]} />,
              },
              {
                id: 'fuel-added',
                when: '2026-12-02',
                title: 'Fuel supply for November added',
                sources: <Sources sources={[factsheet]} />,
              },
            ]}
          />
        </div>
      ),
    },
  ],
} satisfies GalleryEntry;
