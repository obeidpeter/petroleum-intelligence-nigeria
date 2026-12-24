import type { GalleryEntry } from '../../gallery/entry.ts';
import { GroupedList, type Group } from './grouped-list.tsx';

const groups = (start: string): Group[] => [
  {
    id: `${start}-oil`,
    title: 'Oil',
    items: [
      {
        to: 'glossary/condensate',
        label: 'Condensate',
        note: 'A light liquid that comes with gas.',
      },
      {
        to: 'glossary/crude-oil',
        label: 'Crude oil',
        note: 'What refineries work with.',
        current: true,
      },
    ],
  },
  {
    id: `${start}-gas`,
    title: 'Gas, with a longer name of its group',
    items: [
      { to: 'glossary/gas-flaring', label: 'Gas flaring' },
      { to: 'glossary/methane', label: 'Methane', note: 'The largest part of natural gas.' },
    ],
  },
];

export default {
  title: 'Lists by group',
  about:
    'For the index of a guide, a catalogue or a list of sources. The page that is open can be marked.',
  examples: [
    { name: 'With a line about each', content: <GroupedList groups={groups('grouped-full')} /> },
    { name: 'Names alone', content: <GroupedList groups={groups('grouped-brief')} brief /> },
  ],
} satisfies GalleryEntry;
