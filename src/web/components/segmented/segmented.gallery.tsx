import type { GalleryEntry } from '../../gallery/gallery.tsx';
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
