import { useState } from 'preact/hooks';
import { isApproximate } from '../layer-shape/shapes.ts';
import { RecordEntry, RecordList } from '../record-entry/record-entry.tsx';
import { useMapContent } from './files.ts';
import { LiveMap } from './live-map.tsx';
import type { Still } from './still.ts';
import type { Box } from './view.ts';

export interface PlacedMapProps {
  id: string;
  still: Still;
  /** What the map shows first. */
  home: Box;
  homeLabel: string;
  /** Said on it when it has no facility. */
  nothing?: string;
  /** The state that the map is limited to. */
  state?: string;
  /** The record that the map is about. No other is on it. */
  record?: string;
}

/** A map in the middle of a page: of one state, or of one record. */
export default function PlacedMap({ state, record, ...map }: PlacedMapProps) {
  const [pressed, setPressed] = useState<string>();
  if (record)
    return (
      <div class="map-view-of-record">
        <LiveMap {...map} only={[record]} chosen={record} withPlate={false} />
        <TouchHint />
      </div>
    );
  return (
    <div class="map-view-of-state">
      <LiveMap {...map} filter={{ state }} chosen={pressed} onChoose={setPressed} />
      <TouchHint />
      {!map.nothing && (
        <div class="map-view-pressed" role="status">
          {pressed ? (
            <PressedRecord id={pressed} />
          ) : (
            <p data-needs-script>Press a mark to see its name.</p>
          )}
        </div>
      )}
    </div>
  );
}

/** For a touch screen only, where one finger moves the page. */
const TouchHint = () => (
  <p class="map-view-hint" data-needs-script>
    Two fingers move the map.
  </p>
);

/** What the mark stands for, with the way to its record. */
function PressedRecord({ id }: { id: string }) {
  const loaded = useMapContent();
  if (loaded.state !== 'ready') return null;
  const { places, layers } = loaded.content;
  const record = places.find((place) => place.record.id === id)?.record;
  const layer = layers.find((item) => item.id === record?.layer);
  if (!record || !layer) return null;
  return (
    <RecordList label="The mark that you pressed">
      <RecordEntry
        name={record.name}
        to={`assets/${id}`}
        layer={layer}
        status={record.status}
        detail={record.geography}
        approximate={isApproximate(record.precision)}
      />
    </RecordList>
  );
}
