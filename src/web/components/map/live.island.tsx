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
  /** The state that the map is limited to. */
  state: string;
}

/** A map of one state in the middle of a page. */
export default function PlacedMap({ state, ...map }: PlacedMapProps) {
  const [pressed, setPressed] = useState<string>();
  return (
    <div class="map-view-of-state">
      <LiveMap {...map} filter={{ state }} chosen={pressed} onChoose={setPressed} />
      {/* For a touch screen only, where one finger moves the page. */}
      <p class="map-view-hint" data-needs-script>
        Two fingers move the map.
      </p>
      <div class="map-view-pressed" role="status" data-needs-script>
        {pressed ? <PressedRecord id={pressed} /> : <p>Press a mark to see its name.</p>}
      </div>
    </div>
  );
}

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
