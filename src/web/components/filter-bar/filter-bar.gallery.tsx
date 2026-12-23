import type { GalleryEntry } from '../../gallery/gallery.tsx';
import { Chips } from '../chips/chips.tsx';
import { SelectField } from '../field/field.tsx';
import { Segmented } from '../segmented/segmented.tsx';
import { FilterBar, FilterItem } from './filter-bar.tsx';

const months = [
  { value: '2024-01', label: 'January 2024' },
  { value: '2026-11', label: 'November 2026' },
];

export default {
  title: 'Filter bar and chips',
  about:
    'One row above what it changes. On phones the fields stand below each other, and two halves share a line.',
  examples: [
    {
      name: 'With chips, two halves and a control',
      content: (
        <FilterBar label="What the chart shows">
          <FilterItem size="wide">
            <Chips
              label="Measures"
              chips={[
                { id: 'combined', label: 'Oil and condensate', line: 1, remove: { to: 'explore' } },
                { id: 'crude', label: 'Crude oil', line: 2, remove: { to: 'explore' } },
                {
                  id: 'long',
                  label: 'Petrol received, from refineries and from imports',
                  line: 4,
                  remove: () => {},
                },
              ]}
            />
          </FilterItem>
          <FilterItem size="half">
            <SelectField id="bar-from" name="from" label="From" value="2024-01" options={months} />
          </FilterItem>
          <FilterItem size="half">
            <SelectField id="bar-to" name="to" label="To" value="2026-11" options={months} />
          </FilterItem>
          <FilterItem size="fit">
            <Segmented
              name="bar-span"
              label="Last"
              value="all"
              options={[
                { value: '12', label: '12 months' },
                { value: '24', label: '24' },
                { value: '36', label: '36' },
                { value: 'all', label: 'All' },
              ]}
            />
          </FilterItem>
        </FilterBar>
      ),
    },
  ],
} satisfies GalleryEntry;
