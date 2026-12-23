import { useMemo, useRef, useState } from 'preact/hooks';
import { LiveMap, type MapControls } from '../../../../src/web/components/map/live-map.tsx';
import type { Still } from '../../../../src/web/components/map/still.ts';
import { viewNames } from '../../../../src/web/components/map/view.ts';
import { useAddress } from '../../../../src/web/lib/address.ts';
import type { Values } from '../../../../src/web/lib/query.ts';
import { parametersFor } from './parameters.ts';

interface Named {
  id: string;
  name: string;
}

export interface TrialProps {
  start: Values<ReturnType<typeof parametersFor>>;
  layers: Named[];
  states: Named[];
  records: Named[];
  still: Still;
}

const nothing = { layer: [], state: '', q: '' };

/** Uses every part of the map as the page /map does. */
export default function MapTrial({ start, layers, states, records, still }: TrialProps) {
  const [values, setValues] = useState(start);
  const change = (part: Partial<typeof start>) => setValues((last) => ({ ...last, ...part }));
  const parameters = useMemo(
    () => parametersFor(layers, states, records),
    [layers, states, records],
  );
  useAddress(values, parameters);
  const controls = useRef<MapControls>(null);
  return (
    <div class="map-trial">
      <div class="map-trial-map">
        <LiveMap
          id="trial"
          still={still}
          home="nigeria"
          onPhone="coast"
          homeLabel="Show the whole country"
          isPage
          filter={{ layers: values.layer, state: values.state, q: values.q }}
          chosen={values.record}
          place={values.at}
          onChoose={(record) => change({ record })}
          onState={(state) => change({ state })}
          onClear={() => change(nothing)}
          onMove={(at) => change({ at })}
          controls={controls}
        />
      </div>
      <p role="status">
        {records.find(({ id }) => id === values.record)?.name ?? 'Nothing is chosen'}
      </p>
      <p>
        {viewNames.map(({ id, label }) => (
          <button
            type="button"
            data-needs-script
            key={id}
            onClick={() => controls.current?.show(id)}
          >
            {label}
          </button>
        ))}
      </p>
      <label for="trial-words">Words</label>
      <input
        id="trial-words"
        class="map-trial-list"
        value={values.q}
        onInput={({ currentTarget }) => change({ q: currentTarget.value })}
      />
      <label for="trial-layer">Layer</label>
      <select
        id="trial-layer"
        class="map-trial-list"
        onChange={({ currentTarget: { value } }) => change({ layer: value ? [value] : [] })}
      >
        <option value="">All layers</option>
        {layers.map(({ id, name }) => (
          <option value={id} selected={values.layer.includes(id)} key={id}>
            {name}
          </option>
        ))}
      </select>
      <label for="trial-record">Facility</label>
      <select
        id="trial-record"
        class="map-trial-list"
        onChange={({ currentTarget: { value } }) => change({ record: value })}
      >
        <option value="">None</option>
        {records.map(({ id, name }) => (
          <option value={id} selected={id === values.record} key={id}>
            {name}
          </option>
        ))}
      </select>
    </div>
  );
}
