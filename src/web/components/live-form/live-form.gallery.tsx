import type { GalleryEntry } from '../../gallery/entry.ts';
import { SelectField, TextField } from '../field/field.tsx';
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
    'The filters of a list. The list follows while the reader types, and without scripts there is a button. The count says how much is left.',
  examples: [
    { name: 'Everything', content: <Example id="whole" count="168 terms" words="" /> },
    { name: 'Filtered', content: <Example id="filtered" count="3 of 168 terms" words="flare" /> },
  ],
} satisfies GalleryEntry;
