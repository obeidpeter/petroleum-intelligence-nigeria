import type { MapLayer } from '../../../shared/map-records.ts';
import { Button, TextButton } from '../../components/button/button.tsx';
import { CheckBox, CheckBoxes, SelectField, TextField } from '../../components/field/field.tsx';
import { LayerShape, ShapeLegend } from '../../components/layer-shape/layer-shape.tsx';
import { tickedLayers, writeLayers, type Listing } from './listing.ts';
import type { MapValues } from './parameters.ts';

interface Props {
  /** The address of this page and its list, which answers the form when there is no script. */
  action: string;
  values: MapValues;
  layers: readonly MapLayer[];
  states: readonly { id: string; name: string }[];
  longest: number;
  listing: Listing;
  /** True when the script cannot follow the fields. The button is there then. */
  isForm: boolean;
  onChange: (part: Partial<MapValues>) => void;
  /** The reader has pressed Enter. True when the list follows already. */
  onSubmit: () => boolean;
}

/** The name, the state and the layers. The layers are the legend of the map as well. */
export function Filters({
  action,
  values,
  layers,
  states,
  longest,
  listing,
  isForm,
  onChange,
  onSubmit,
}: Props) {
  const all = layers.map(({ id }) => id);
  const ticked = tickedLayers(values.layers, all);
  const toggle = (id: string, isTicked: boolean) =>
    onChange({
      layers: writeLayers(isTicked ? [...ticked, id] : ticked.filter((other) => other !== id), all),
    });
  return (
    <form
      class="map-filters"
      method="get"
      action={action}
      aria-label="Filter the facilities"
      autocomplete="off"
      onSubmit={(event) => {
        if (onSubmit()) event.preventDefault();
      }}
    >
      {values.asset && <input type="hidden" name="asset" value={values.asset} />}
      <div class="map-fields">
        <TextField
          id="map-words"
          name="q"
          type="search"
          label="Name or operator"
          value={values.q}
          longest={longest}
          onType={(q) => onChange({ q })}
        />
        <SelectField
          id="map-state"
          name="state"
          label="State"
          value={values.state}
          options={[
            { value: '', label: 'All states' },
            ...states.map(({ id, name }) => ({ value: id, label: name })),
          ]}
          onPick={(state) => onChange({ state })}
        />
      </div>
      <div class="map-layers">
        <CheckBoxes label="Layers">
          {layers.map(({ id, label, shape, group }) => (
            <CheckBox
              name="layers"
              value={id}
              checked={ticked.includes(id)}
              count={listing.layers[id] ?? 0}
              onToggle={(isTicked) => toggle(id, isTicked)}
              key={id}
            >
              <LayerShape shape={shape} group={group}>
                <span class={ticked.includes(id) ? undefined : 'map-layer-off'}>{label}</span>
              </LayerShape>
            </CheckBox>
          ))}
        </CheckBoxes>
        <span class="map-all">
          <TextButton
            needsScript
            onClick={() => onChange({ layers: writeLayers(ticked.length ? [] : all, all) })}
          >
            {ticked.length ? 'Untick all' : 'Tick all'}
          </TextButton>
        </span>
        <ShapeLegend counts={listing.forms} />
      </div>
      <p class="map-submit" {...(isForm ? {} : { 'data-without-script': true })}>
        <Button type="submit">Show the results</Button>
      </p>
    </form>
  );
}
