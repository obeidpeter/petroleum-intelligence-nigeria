import type { GalleryEntry } from '../../gallery/entry.ts';
import { Segmented, SegmentedLinks } from './segmented.tsx';

const modes = [
  { value: 'value', label: 'Value' },
  { value: 'index', label: 'Index' },
  { value: 'year', label: 'Yearly change' },
  { value: 'month', label: 'Monthly change' },
];

export default {
  title: 'Segmented control',
  about: 'Two to four options of one thing. More need a select.',
  examples: [
    {
      name: 'Three options, one of them not available',
      content: (
        <Segmented
          name="span"
          label="Last"
          value="24"
          options={[
            { value: '12', label: '12 months' },
            { value: '24', label: '24 months' },
            { value: 'all', label: 'All', disabled: true },
          ]}
        />
      ),
    },
    {
      name: 'Four options',
      content: <Segmented name="mode" label="Show as" value="value" options={modes} />,
    },
    {
      name: 'With a hint',
      content: (
        <Segmented
          name="unit"
          label="Unit"
          value="day"
          options={[
            { value: 'day', label: 'Barrels a day' },
            { value: 'month', label: 'Barrels' },
          ]}
          hint="A month with 31 days has more barrels than one with 28, also when the daily rate is the same."
        />
      ),
    },
    {
      name: 'Links, where each option is an address',
      content: (
        <SegmentedLinks
          label="View"
          options={[
            { label: 'Chart', to: 'explore', current: true },
            { label: 'Table', to: 'explore', query: { view: 'table' }, current: false },
          ]}
        />
      ),
    },
  ],
} satisfies GalleryEntry;
