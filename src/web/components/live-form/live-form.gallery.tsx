import type { GalleryEntry } from '../../gallery/entry.ts';
import { CheckBox, CheckBoxes, SelectField, TextField } from '../field/field.tsx';
import { FilterItem } from '../filter-bar/filter-bar.tsx';
import { quote } from '../../lib/query.ts';
import { LiveForm } from './live-form.tsx';

const Example = ({ id, count, words }: { id: string; count: string; words: string }) => (
  <>
    <LiveForm
      results={`${id}-results`}
      action="/gallery"
      label={`Filter the ${id} list`}
      count={count}
      chosen={[words && quote(words)]}
    >
      <FilterItem size="wide">
        <TextField id={`${id}-words`} name="q" label="Term" type="search" value={words} />
      </FilterItem>
      <FilterItem>
        <SelectField
          id={`${id}-subject`}
          name="subject"
          label="Subject"
          value=""
          options={[
            { value: '', label: 'All subjects' },
            { value: 'gas', label: 'Gas' },
          ]}
        />
      </FilterItem>
    </LiveForm>
    <p id={`${id}-results`}>The list stands here.</p>
  </>
);

export default {
  title: 'Live form',
  about:
    'The filters of a list, or the choices that a page is worked out for. The page follows while the reader types, and without scripts there is a button. The count says how much is left.',
  examples: [
    { name: 'Everything', content: <Example id="whole" count="168 terms" words="" /> },
    { name: 'Filtered', content: <Example id="filtered" count="3 of 168 terms" words="flare" /> },
    {
      name: 'Choices that a page is worked out for',
      content: (
        <>
          <LiveForm
            purpose="choices"
            results="plan-results"
            action="/gallery"
            label="Choose what the page is for"
            count="8 steps, ₦1,290,000 in fees"
            chosen={['Business: filling station']}
          >
            <CheckBoxes
              label="Business"
              hint="Each one has its own licence."
              otherwise={{ name: 'business', value: 'none' }}
            >
              <CheckBox name="business" value="station" checked>
                Filling station
              </CheckBox>
              <CheckBox name="business" value="depot" checked={false}>
                Depot
              </CheckBox>
            </CheckBoxes>
          </LiveForm>
          <p id="plan-results">The steps and the sums stand here.</p>
        </>
      ),
    },
  ],
} satisfies GalleryEntry;
