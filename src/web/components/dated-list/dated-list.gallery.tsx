import type { GalleryEntry } from '../../gallery/entry.ts';
import { factsheet, nuprcOil } from '../../gallery/examples.ts';
import { JumpLink } from '../link/site-link.tsx';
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
    rule: 'From the dates of its releases for June to October 2026',
    kind: 'Publication or decision',
    certainty: 'expected',
    sources: [nuprcOil],
  },
  {
    id: 'registration',
    when: { date: '2027-01-15', lastSafeDay: '2027-01-15' },
    time: '4.30 pm',
    title: 'Registration closes for the 2026 licensing round',
    certainty: 'confirmed',
    sources: [guidelines],
    important: true,
  },
  {
    id: 'before',
    when: { date: '2027-01-31', lastSafeDay: '2027-01-30' },
    title: 'A date that has to be met before the day itself',
    who: 'Licensees, lessees, gas producers and flare gas permit holders',
    late: 'The report for the month before was due on 30 December 2026.',
    note: 'What has to be done, in one or two sentences. The text is as wide as any other text, so that a long one can be read with ease on a wide screen as well.',
    rule: 'Before the last day of each month',
    kind: 'Report or return',
    certainty: 'confirmed',
    sources: [guidelines],
    file: { href: '/data/v1/calendar/all.ics', label: 'Add to your calendar' },
  },
  {
    id: 'open',
    when: { date: '2026-12-01', endDate: '2027-01-29', lastSafeDay: '2027-01-29' },
    title: <JumpLink to="rule">An event that has begun, with a link to more about it</JumpLink>,
    certainty: 'confirmed',
    sources: [guidelines],
  },
  {
    id: 'rule',
    when: 'Within 60 days after the end of the year',
    title: 'An event that has only a rule',
    kind: 'Report or return',
    sources: [guidelines],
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
                sources: [nuprcOil],
              },
              {
                id: 'fuel-added',
                when: '2026-12-02',
                title: 'Fuel supply for November added',
                sources: [factsheet],
                links: [{ to: 'catalogue', label: 'Data catalogue' }],
              },
            ]}
          />
        </div>
      ),
    },
  ],
} satisfies GalleryEntry;
