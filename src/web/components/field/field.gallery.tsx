import type { GalleryEntry } from '../../gallery/entry.ts';
import { FilterBar, FilterItem } from '../filter-bar/filter-bar.tsx';
import { LayerShape } from '../layer-shape/layer-shape.tsx';
import { CheckBox, CheckBoxes, SelectField, TextField } from './field.tsx';

export default {
  title: 'Fields',
  about: 'The label stands above. A problem says what to type instead.',
  examples: [
    {
      name: 'Text, number and select',
      content: (
        <FilterBar label="Examples of fields">
          <FilterItem>
            <TextField id="field-name" name="q" label="Name or operator" type="search" />
          </FilterItem>
          <FilterItem>
            <TextField id="field-amount" name="amount" label="Land" sign="₦" value="250,000" />
          </FilterItem>
          <FilterItem>
            <SelectField
              id="field-state"
              name="state"
              label="State"
              value="rivers"
              options={[
                { value: '', label: 'All states' },
                {
                  group: 'South South',
                  options: [
                    { value: 'akwa-ibom', label: 'Akwa Ibom' },
                    { value: 'rivers', label: 'Rivers' },
                  ],
                },
              ]}
            />
          </FilterItem>
        </FilterBar>
      ),
    },
    {
      name: 'With a hint and with a problem',
      content: (
        <div class="gallery-narrow flow">
          <TextField
            id="field-hint-example"
            name="tank"
            label="Tank size"
            value="5"
            hint="In tonnes. The fee depends on it."
          />
          <TextField
            id="field-problem-example"
            name="amount"
            label="Land"
            sign="₦"
            value="2o0"
            problem="Use digits only, such as 250,000."
          />
          <SelectField
            id="field-select-problem"
            name="month"
            label="From"
            value="2030-01"
            options={[{ value: '2030-01', label: 'January 2030' }]}
            problem="Pick a month up to November 2026."
          />
        </div>
      ),
    },
    {
      name: 'Boxes',
      content: (
        <div class="gallery-narrow">
          <CheckBoxes label="Layers">
            <CheckBox name="layer" value="field" checked count={38}>
              <LayerShape shape="circle" group="production">
                Oil and gas fields
              </LayerShape>
            </CheckBox>
            <CheckBox name="layer" value="lng" checked={false} count={6}>
              <LayerShape shape="pentagon" group="gas">
                LNG plants
              </LayerShape>
            </CheckBox>
            <CheckBox name="layer" value="none" checked={false} count={0} disabled>
              Not in this state
            </CheckBox>
          </CheckBoxes>
        </div>
      ),
    },
    {
      name: 'Boxes with a hint',
      content: (
        <div class="gallery-narrow">
          <CheckBoxes
            label="Tank"
            hint="A buried tank needs one more permission."
            otherwise={{ name: 'tank', value: 'none' }}
          >
            <CheckBox name="tank" value="buried" checked={false}>
              Buried tank
            </CheckBox>
          </CheckBoxes>
        </div>
      ),
    },
  ],
} satisfies GalleryEntry;
